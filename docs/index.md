---
layout: page
pageClass: land-page
---

<Landing>

```js
import { create } from '@alaaldeen.hammad/mawid';
import '@alaaldeen.hammad/mawid/css';

// load() and send() are your own fetch calls; they return JSON
const cal = create('#calendar', {
  resources: [
    { id: 'derm', name: 'Dermatology', capacity: { perSlot: 2 } },
    { id: 'xray', name: 'X-ray', slotMinutes: 20 }
  ],
  provider: {
    // the days on screen, for the resources on screen
    events: ({ resourceIds, from, to, signal }) =>
      load(`/bookings?for=${resourceIds}&from=${from}&to=${to}`, { signal }),
    // one change: added, moved, resized or edited
    save: change => send('/bookings', change),
    remove: booking => send(`/bookings/${booking.id}/cancel`)
  }
});

// a click or a stretch over free time asks for your form
cal.on('createRequest', ctx => openBookingForm(ctx));
```

</Landing>
