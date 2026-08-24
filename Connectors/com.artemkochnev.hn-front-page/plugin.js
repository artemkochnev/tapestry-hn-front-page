const FRONT_PAGE_SIZE = 30;
const MAX_CONCURRENT_REQUESTS = 6;
const MAX_SEEN_IDS = 1000;
const SEEN_IDS_KEY = "seen-story-ids";

function load() {
	const endpoint = site + "/v0/topstories.json";

	sendRequest(endpoint)
		.then((text) => {
			const ids = parseFrontPageIds(text);
			const seenIds = readSeenIds();
			const seenLookup = makeLookup(seenIds);
			const newIds = ids.filter((id) => !seenLookup[id]);

			if (newIds.length === 0) {
				processResults(null);
				return null;
			}

			return fetchStories(newIds).then((responses) => {
				const loadedIds = [];
				const items = [];

				responses.forEach((response) => {
					if (response.story == null) {
						return;
					}

					loadedIds.push(response.id);

					if (isDisplayable(response.story)) {
						items.push(makeItem(response.story));
					}
				});

				writeSeenIds(seenIds.concat(loadedIds));
				processResults(items.length > 0 ? items : null);
				return null;
			});
		})
		.catch((error) => {
			processError(error);
		});
}

function parseFrontPageIds(text) {
	const value = JSON.parse(text);

	if (!Array.isArray(value)) {
		throw new Error("The Hacker News top-stories response was not an array.");
	}

	return value
		.filter((id) => typeof id === "number" && isFinite(id))
		.slice(0, FRONT_PAGE_SIZE);
}

function fetchStories(ids) {
	const responses = new Array(ids.length);
	let nextIndex = 0;

	function worker() {
		if (nextIndex >= ids.length) {
			return Promise.resolve();
		}

		const index = nextIndex;
		const id = ids[index];
		nextIndex += 1;

		return sendRequest(site + "/v0/item/" + id + ".json")
			.then((text) => {
				responses[index] = {
					id: id,
					story: JSON.parse(text)
				};
			})
			.catch((error) => {
				console.log("Could not load Hacker News item " + id + ": " + error);
				responses[index] = { id: id, story: null };
			})
			.then(worker);
	}

	const workerCount = Math.min(MAX_CONCURRENT_REQUESTS, ids.length);
	const workers = [];

	for (let index = 0; index < workerCount; index += 1) {
		workers.push(worker());
	}

	return Promise.all(workers).then(() => responses);
}

function isDisplayable(story) {
	return story != null &&
		story.deleted !== true &&
		story.dead !== true &&
		story.type === "story" &&
		typeof story.id === "number" &&
		typeof story.time === "number" &&
		typeof story.title === "string";
}

function makeItem(story) {
	const discussionUrl = "https://news.ycombinator.com/item?id=" + story.id;
	const articleUrl = safeArticleUrl(story.url, discussionUrl);
	const host = displayHost(articleUrl);
	const item = Item.createWithUriDate(
		articleUrl,
		new Date(story.time * 1000)
	);

	item.annotations = [Annotation.createWithText(host)];
	item.attachments = [
		LinkAttachment.createWithUrl(articleUrl),
	];
	item.title = decodeEntities(story.title);
	item.body = makeBody(story, discussionUrl);

	return item;
}

function makeBody(story, discussionUrl) {
	let body = "<p><a href=\"" + discussionUrl + "\">View Comments</a></p>";

	if (typeof story.text === "string" && story.text.length > 0) {
		body += story.text;
	}

	return body;
}

function safeArticleUrl(value, fallback) {
	if (typeof value === "string" && /^https?:\/\//i.test(value)) {
		return value;
	}

	return fallback;
}

function displayHost(value) {
	return value
		.replace(/^https?:\/\//i, "")
		.replace(/^www\./i, "")
		.split(/[\/#?]/)[0] || "news.ycombinator.com";
}

function readSeenIds() {
	const storedValue = getItem(SEEN_IDS_KEY);

	if (storedValue == null) {
		return [];
	}

	try {
		const value = JSON.parse(storedValue);

		if (!Array.isArray(value)) {
			return [];
		}

		return value.filter((id) => typeof id === "number" && isFinite(id));
	} catch (error) {
		console.log("Ignoring invalid Hacker News connector storage: " + error);
		return [];
	}
}

function writeSeenIds(ids) {
	const lookup = {};
	const uniqueIds = [];

	ids.forEach((id) => {
		if (!lookup[id]) {
			lookup[id] = true;
			uniqueIds.push(id);
		}
	});

	setItem(SEEN_IDS_KEY, JSON.stringify(uniqueIds.slice(-MAX_SEEN_IDS)));
}

function makeLookup(ids) {
	const lookup = {};

	ids.forEach((id) => {
		lookup[id] = true;
	});

	return lookup;
}

function decodeEntities(value) {
	const namedEntities = {
		amp: "&",
		apos: "'",
		gt: ">",
		lt: "<",
		quot: "\""
	};

	return String(value)
		.replace(/&#x([0-9a-f]+);/gi, (match, digits) =>
			codePointToString(parseInt(digits, 16), match))
		.replace(/&#([0-9]+);/g, (match, digits) =>
			codePointToString(parseInt(digits, 10), match))
		.replace(/&(amp|apos|gt|lt|quot);/g, (match, name) => namedEntities[name]);
}

function codePointToString(codePoint, fallback) {
	if (!isFinite(codePoint) || codePoint < 0 || codePoint > 0x10ffff) {
		return fallback;
	}

	return String.fromCodePoint(codePoint);
}
