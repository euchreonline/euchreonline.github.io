---
title: "Contact Us"
seo_title: "Contact Us | Euchre Online"
description: "Report a problem with the Euchre game, suggest a correction to an article, or send us a question."
permalink: /contact/
---

Is something not working in the game? Did you find a mistake in our rules, or do you have an idea for an article? We would like to hear from you.

{% if site.contact_email and site.contact_email != "" %}
## Email

Write to us at [{{ site.contact_email }}](mailto:{{ site.contact_email }}).

{% endif %}
## Message us on GitHub

You can [open a message on our GitHub page]({{ site.github_repo }}/issues/new). You need a free GitHub account. **Messages there are public**, so please do not include private details such as your phone number or address.

## Reporting a game problem

These details help us find the cause:

- Your device and browser, such as Chrome on an Android phone
- Which suit was trump, and who called it
- The card you tried to play
- What happened, and what you expected

If the game says you must follow suit and you think it is wrong, check your jacks first. The [left bower](/blog/euchre-trump-order/) counts as trump, not as its printed suit.
