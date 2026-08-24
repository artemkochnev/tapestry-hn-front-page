# Hacker News Front Page for Tapestry

A [Tapestry](https://usetapestry.com/) connector that adds stories when they
appear on the Hacker News front page. It uses the official Hacker News Firebase
API directly and does not depend on the Algolia search index.

This repository contains two connectors:

- [`com.artemkochnev.hn-front-page`](Connectors/com.artemkochnev.hn-front-page)
  dates stories by their original Hacker News submission time.
- [`com.artemkochnev.hn-front-page-arrivals`](Connectors/com.artemkochnev.hn-front-page-arrivals)
  dates stories when the connector first observes them on the front page.

Open the `Connectors` directory in Tapestry Loom to develop or test either one.

## Behavior

- The first load imports the first 30 IDs returned by `topstories`, matching the
  first page of Hacker News.
- Later loads add stories that have newly appeared in those 30 positions.
- Ask HN and Show HN posts are included; job posts are excluded.
- Linked stories use the submitted article as their destination and show its
  host as an annotation. Self posts link to their Hacker News discussion.
- The standard connector uses story creation time. The arrivals connector uses
  its first-observed time and shows the original submission date in the body.
  Same-refresh arrivals are ordered by their Hacker News rank.
