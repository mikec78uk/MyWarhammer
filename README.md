# My Warhammer – prototype

Clickable wireframe prototype of My Warhammer (account hub, My Details, My Subscriptions, My Library, Redeem a Code), built in the Bluewire wireframe style for usability testing and sign-off.

Plain HTML, CSS and JavaScript with no build step. To run it locally:

```bash
python3 -m http.server 8737 --directory .
```

then open http://localhost:8737. Use the **Prototype** panel (bottom left) to switch signed-in, subscription plan and status. Team notes are hidden for now (`TEAM_NOTES_OPTION` in `js/app.js`).
