# Hacker News Front Page

Adds stories to Tapestry when they appear on the first page of Hacker News.

This connector talks directly to the
[official Hacker News API](https://github.com/HackerNews/API). It does not use
the Algolia search API or require an account.

On its first load, the feed imports the current front-page stories. Future
loads add stories that have newly reached the front page. Ask HN and Show HN
posts are included; job posts are excluded.

Linked stories open the submitted article and show its host as an annotation.
Each item provides the submitted article and Hacker News discussion as ordered
link attachments, along with a separate "view comments" link in the body.
