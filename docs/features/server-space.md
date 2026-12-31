# The Server space

The account that set Hodi up runs the server, with any adult it makes server admin. The **Server** item, last of the
sidebar's main lists and shown to them only, opens a space of its own, apart from the app, with the count of requests
waiting in _To do_ beside it. It has its own sidebar on a computer and its own levels on a phone, and the house button
goes back to the app.

> [!NOTE]
> The server sees accounts and numbers, never what anyone reads nor their settings.

- **Overview**: a dashboard of every account and profile together, only totals. Its figures and day by day chart
  cover visits, articles read, hours of reading, videos and shares, beside the period before. Cards add who has Hodi
  open right now (kept in memory only), the profiles, the most read topics and sources, and the server's health: feeds,
  last backup, e-mail, plugins and version. The period is 7, 30 or 90 days, a year, all, or any two dates from
  **Choose dates**. A plugin can add its own cards after Hodi's.
- **Accounts**: every account, with a search, the admins first and then the users, each under its title, and
  **Invite someone** under the list. A crown on an account's square marks a server admin, and an orange mark one with
  no visit for 30 days (`accounts.inactive_after` in `config.yml`), whose page says _Inactive since_. An account's page
  gives its e-mail, role, last sign-in and devices, makes a code for a new password once its person asked for one, and
  **Make server admin** gives an adult the same role (with the admin's password).
- **Suspend**, on an account's page, signs it out everywhere and keeps it from signing in, with nothing erased, until
  **Reactivate**. A server admin can't be suspended. Accounts a plugin suspended show there too, and reactivate the
  same way.
- **Delete**, at the end of an account's page, under _Suspend, delete or block_, asks for the server admin's password
  and app code. An account goes with its profile, and with its children's accounts when it is their only parent. The
  server admin's own account goes from _My account_, once another adult is server admin.
- **Block**, beside _Delete_ on an account's page, deletes it the same way and keeps its e-mail from making an account
  again, by any way in (a code, a plugin's sign-up, _Change e-mail_). Only a hash of the address is kept. At sign-in
  the person reads _This account was blocked on this server_. There is no blocking by IP address.
- **General**: the server's addresses. **Hodi's address** is the one the e-mails' links open; it starts as the address
  the page is open at, and the e-mailed codes of _Forgot password_ need it. The **public home page** is a site's
  address, such as Hodi's presentation page. A browser that never signed in on this server, opening its bare address,
  goes there instead of _Sign in_. Once it has signed in, or with an address of the app's own (`#/sign-in`, a code's
  or a reset code's button), _Sign in_ opens as usual. Empty by default.
- **Content**: how long the server keeps what it fetches. An article stays in the lists 1 to 14
  days (3 by default), a video 7 to 180 days (60), and the text of a read article 1 to 30 days (7). It also caps the
  sources the server follows, all accounts together, and **Review sources** (off by default) makes every source an
  account adds wait in _To do_ before it enters the catalogue.
- **Backups**: the nightly copies of the database and of the plugins' data, 1 to 30 kept (7 by default). It makes a copy
  at once, and downloads or restores one with the account's password, since a copy holds everyone's data.
- **E-mail**: the mail server Hodi sends through, one row at a time: the server with its port and security, its user
  name and password, and the sender. Until the server and the sender are both there, Hodi sends no e-mail at all. Once
  saved, the server's password is never shown again, not even to the admin. A test goes to the admin's address.
- **To do**: the requests the server asks its admins to act on, in their language, one row each, filtered by kind
  (sources, reports, password codes, plugins); the count of those waiting shows beside _To do_ in the sidebar. A row
  opens where its request is done: a password code on the account that asked it, with its orange notice; a plugin's on
  the plugin's page; a source to review in _To do_ itself, accepted or refused (asked first) with its topics and
  whether it suits teens and children (with _Review sources_ on in _Content_, every source an account adds waits
  there; Hodi's own list never does); a reported source in _To do_ too, with how many reported it and why (never who),
  then _Ignore_ or _Take out of the catalogue_ (asked first: those who read it keep it); a reported share in _To do_
  as well, as it was received with its note and the reason, and its sender, whose account page blocks or deletes it,
  then _Ignore_ (who reported it is never shown). A report keeps its copy of the share (title, link, note, sender's
  name) until the admin ignores it, then 30 days; blocking the share's site leaves that copy as the admin's record.
  Once done, a request leaves _All_ for _Handled_, the last filter, for 7 days, then goes. A reported problem waits in
  _To do_ with its sender's name, their message and the details they attached; opening it shows them _Read_. _Pass it
  on to the Hodi team_ fills in a GitHub issue or an e-mail from it, and _Mark as handled_ ends it. A notice that asks
  nothing, such as the weekly report, only goes out by e-mail or push. Under a source to review or a reported one,
  _Block this site_ is for illegal content. Its dialog first says what goes; after the admin's password and app code,
  its site's whole domain is blocked, or on a host many people share (YouTube, Substack, a podcast host…) its feed
  alone. Every source on it goes, with everything read of it (articles, texts, pictures, copies in _Saved_ and
  _Shared_, a teen's requests), it leaves every account's list, and nobody can add it again (_Source unavailable on
  this server_). The account that added this source is blocked too, and the admin never learns which; never the server
  admin's own. A source of `sources.yml` is never blocked. The server's backups keep their copy until they rotate out.
- **Blocks**: the blocked domains, latest first, with a search, each unblocked after the admin's password (nothing
  erased comes back); and _Unblock an address_ for an account blocked by mistake, whose e-mail the admin types.
- **Alerts**: for each kind of notification, Hodi's and the plugins', whether it also goes out by e-mail or push, or
  not at all.
- **Plugins**: the server's admin adds, turns on and off, sets and removes them. _Available_ lists the plugins of
  [Hodi's registry](https://github.com/leclaudeur/hodi-plugin-registry), to install or update from there, and
  **Install from a file** takes any other. A plugin can add its own group of sections to this sidebar, and one
  made for every profile gets an entry in _Settings_.

Restoring a copy first keeps a copy of how things are now, then restarts Hodi with the copy in place. The plugins' data
goes back to the same moment, and what was deleted since the copy, such as an account or a profile, is deleted again.

_Forgot password_ on the sign-in page always answers the same, whether an account has that e-mail or not. Once _E-mail_
is set and _General_ has Hodi's address, the account gets an 8-character code valid for one hour, once, with a button
that fills it in. On a server that sends no e-mail, the page asks the server's admin instead: the request lands in
_Notifications_, the account's page shows _Code asked_, and **Make a code** there gives the code to hand over. Without a
request, or after a week, the account's page makes no code: the person asks again. Either way, the person types it,
chooses a new password, which signs out the account's other devices, and enters Hodi. **I have a code** on that page
goes straight to the code, for someone coming back with it later. Wrong codes count against the device, as wrong
passwords do.

[← Back to the features](../features.md)
