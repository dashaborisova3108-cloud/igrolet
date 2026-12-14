const icons = {
  "sound": "M3 9h4l5-4v14l-5-4H3z M16 9q3 3 0 6M19 6q6 6 0 12",
  "mute": "M3 9h4l5-4v14l-5-4H3z M16 10l5 5m0-5-5 5",
  "home": "M3 11q0-2 2-3.5L10 3.5Q12 2 14 3.5L19 7.5Q21 9 21 11v7q0 3-3 3h-3v-6a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v6H6q-3 0-3-3z",
  "add": "M12 4v16M4 12h16",
  "grid": "M4 3h4q2 0 2 2v3q0 2-2 2H5q-2 0-2-2V5Q3 3 4 3ZM16 3h3q2 0 2 2v3q0 2-2 2h-3q-2 0-2-2V5Q14 3 16 3ZM5 14h3q2 0 2 2v3q0 2-2 2H5q-2 0-2-2v-3Q3 14 5 14ZM16 14h3q2 0 2 2v3q0 2-2 2h-3q-2 0-2-2v-3Q14 14 16 14Z",
  "wand": "M3 18 13 8l3 3L6 21q-1 1-3 0-1-2 0-3ZM10 11l3 3M5 4v4M3 6h4M19 2v5M16.5 4.5h5M19 14v6m-3-3h6",
  "edit": "M4 15 16 3q1-1 2 0l3 3q1 1 0 2L9 20l-6 1z M14 5l5 5",
  "play": "M6 4.7Q6 2 9 3.8l11 6.7q2 1.5 0 3L9 20.2Q6 22 6 19.3Z",
  "dice": "M6 3H18Q21 3 21 6v12q0 3-3 3H6q-3 0-3-3V6Q3 3 6 3ZM8 8h.25M12 12h.25M16 16h.25M8 16h.25M16 8h.25",
  "right": "m9 6 6 6-6 6",
  "back": "M21 12H4m7-7-7 7 7 7",
  "close": "M6 6l12 12M6 18 18 6",
  "tick": "m4 12 5 5L20 6",
  "mic": "M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6",
  "cube": "m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10m-5-17 9 5",
  "search": "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0zm-2 5.5 5 5",
  "filter": "M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zm7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z",
  "refresh": "M20 5v6h-6M20 11a8 8 0 1 0-2 6"
};

export function StarIcon({name}: {name: keyof typeof icons}) {
  return <svg className="star-icon" aria-hidden="true" viewBox="0 0 24 24" fill={name === 'play' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={name === 'add' ? 3 : 2.2} strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]} /></svg>;
}
