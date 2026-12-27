# Capacity and overbooks

Dermatology takes two patients per slot and three overbooks a day. 09:00 is full; the cancelled visit at 09:15 doesn't count (`countsTowardSlot`); 11:00 is a blocked meeting. Book outside the hours and it becomes an overbook, until the day's limit is reached.

<MawidDemo name="capacity" :height="560" />

<<< @/gallery/demos/capacity.js#demo

More: `recipes.md`. The demo runs on the documentation site; on GitHub, its code is [`demos/capacity.js`](demos/capacity.js).
