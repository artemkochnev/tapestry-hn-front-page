const FRONT_PAGE_SIZE = 30;
const MAX_CONCURRENT_REQUESTS = 6;
const MAX_STORED_IDS = 1000;
const SEEN_IDS_KEY = "seen-story-ids";
const FIRST_SEEN_KEY = "first-seen-times";

function load() {
	const endpoint = site + "/v0/topstories.json";

	sendRequest(endpoint)
		.then((text) => {
			const ids = parseFrontPageIds(text);
			const observedAt = Date.now();
			const seenIds = readSeenIds();
			const seenLookup = makeLookup(seenIds);
			const firstSeenTimes = readFirstSeenTimes();

			ids.forEach((id, rank) => {
				if (!isValidTimestamp(firstSeenTimes[id])) {
					// Break same-refresh timestamp ties in Hacker News rank order.
					firstSeenTimes[id] = observedAt - rank;
				}
			});

			writeFirstSeenTimes(firstSeenTimes, seenIds.concat(ids));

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
						items.push(makeItem(
							response.story,
							firstSeenTimes[response.id]
						));
					}
				});

				const updatedSeenIds = seenIds.concat(loadedIds);
				writeSeenIds(updatedSeenIds);
				writeFirstSeenTimes(firstSeenTimes, updatedSeenIds.concat(ids));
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

function makeItem(story, firstSeenTime) {
	const discussionUrl = "https://news.ycombinator.com/item?id=" + story.id;
	const articleUrl = safeArticleUrl(story.url, discussionUrl);
	const host = displayHost(articleUrl);
	const itemDate = isValidTimestamp(firstSeenTime) ?
		new Date(firstSeenTime) : new Date();
	const item = Item.createWithUriDate(articleUrl, itemDate);

	item.annotations = [Annotation.createWithText(host)];
	item.attachments = [
		LinkAttachment.createWithUrl(articleUrl),
	];
	item.title = decodeEntities(story.title);
	item.body = makeBody(story, discussionUrl);

	return item;
}

function makeBody(story, discussionUrl) {
	const originalDate = escapeHTML(formatOriginalDate(story.time));
	let body = "";

	if (typeof story.text === "string" && story.text.length > 0) {
		body += story.text;
	}

	body += "<p><em>Originally posted " + originalDate + "</em></p>";
	body += "<p><a href=\"" + discussionUrl + "\">View Comments</a></p>";

	return body;
}

function formatOriginalDate(unixTime) {
	const date = new Date(unixTime * 1000);

	try {
		return date.toLocaleString(undefined, {
			dateStyle: "medium",
			timeStyle: "short"
		});
	} catch (error) {
		return date.toLocaleString();
	}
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
		console.log("Ignoring invalid Hacker News connector ID storage: " + error);
		return [];
	}
}

function writeSeenIds(ids) {
	setItem(SEEN_IDS_KEY, JSON.stringify(uniqueIds(ids).slice(-MAX_STORED_IDS)));
}

function readFirstSeenTimes() {
	const storedValue = getItem(FIRST_SEEN_KEY);

	if (storedValue == null) {
		return {};
	}

	try {
		const value = JSON.parse(storedValue);

		if (value == null || typeof value !== "object" || Array.isArray(value)) {
			return {};
		}

		return value;
	} catch (error) {
		console.log("Ignoring invalid Hacker News timestamp storage: " + error);
		return {};
	}
}

function writeFirstSeenTimes(firstSeenTimes, orderedIds) {
	const storedTimes = {};
	const idsToKeep = uniqueIds(orderedIds).slice(-MAX_STORED_IDS);

	idsToKeep.forEach((id) => {
		if (isValidTimestamp(firstSeenTimes[id])) {
			storedTimes[id] = firstSeenTimes[id];
		}
	});

	setItem(FIRST_SEEN_KEY, JSON.stringify(storedTimes));
}

function isValidTimestamp(value) {
	return typeof value === "number" && isFinite(value) && value > 0;
}

function uniqueIds(ids) {
	const lookup = {};
	const values = [];

	ids.forEach((id) => {
		if (!lookup[id]) {
			lookup[id] = true;
			values.push(id);
		}
	});

	return values;
}

function makeLookup(ids) {
	const lookup = {};

	ids.forEach((id) => {
		lookup[id] = true;
	});

	return lookup;
}

function escapeHTML(value) {
	return String(value)
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/\"/g, "&quot;")
		.replace(/'/g, "&#39;");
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
