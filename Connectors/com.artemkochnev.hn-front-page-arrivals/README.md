# HN Front Page Arrivals

Adds stories to Tapestry when they are first observed on the Hacker News front
page.

This connector talks directly to the
[official Hacker News API](https://github.com/HackerNews/API). It does not use
the Algolia search API or require an account.

The first load imports the current front-page stories using the current time.
Future loads date newly observed stories when the connector sees them in the
first 30 positions. This time is local to the feed and is only as precise as its
refresh interval. Stories first seen in the same refresh use tiny timestamp
offsets so their feed order matches their Hacker News rank. Ask HN and Show HN
posts are included; job posts are excluded.

For self posts, the post body appears first. Each item then shows its original
Hacker News submission date in italics, followed by a separate comments link.
Linked stories open the submitted article and show its host as an annotation.
