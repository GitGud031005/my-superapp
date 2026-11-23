Wide calling cards use cutout lettering over the concentric rings. At widths up to 560px, the card becomes portrait and wraps the message in body type on a solid light surface. The narrow card grows with the message. An accessible text equivalent contains the full message. With `onFlip`, the card is a toggle button named "Show the logo side".

Pass `assetBase={null}` to display an original CSS mark. The same mark appears if the logo image fails to load.

```jsx
<CallingCard to="The Distorted King of Procrastination," body="We will steal your distorted desire." flipped={f} onFlip={() => setF(!f)} />
```
