# MMM-Ntfy

A [MagicMirror²](https://github.com/MichMich/MagicMirror) module that connects to an [ntfy.sh](https://ntfy.sh) server and displays incoming notifications as **popup overlays** that float over all other modules and auto-dismiss after a configurable timeout.

## Installation

```bash
cd ~/MagicMirror/modules
git clone <this-repo> MMM-Ntfy
```

No extra npm packages required — uses Node's built-in `https`/`http` modules.

## Configuration

```js
{
    module: "MMM-Ntfy",
    position: "bottom_bar", // required by MM but popup ignores it
    config: {
        server: "ntfy.rewky.pw",
        topic: "Tewky",
        token: "tk_...", // optional access token
        useSSL: true,
        notificationTimeout: 10000,
        animationDuration: 400,
        popupPosition: "top-right",
        maxPopups: 5,
    }
}
```

## Config Options

| Option                | Default       | Description |
|-----------------------|---------------|-------------|
| `server`              | `ntfy.rewky.pw` | Hostname of your ntfy server (no protocol) |
| `topic`               | `Tewky`       | Topic to subscribe to |
| `token`               | `""`          | Optional: Access token for protected topics |
| `useSSL`              | `true`        | Use HTTPS |
| `notificationTimeout` | `10000`       | Auto-dismiss after this many ms. `0` = never dismiss |
| `animationDuration`   | `400`         | Slide-in / fade-out speed in ms |
| `popupPosition`       | `top-right`   | Where to stack popups (see below) |
| `maxPopups`           | `5`           | Max popups visible at once |

### `popupPosition` values

| Value           | Location |
|-----------------|----------|
| `top-right`     | Top-right corner (default) |
| `top-left`      | Top-left corner |
| `bottom-right`  | Bottom-right corner |
| `bottom-left`   | Bottom-left corner |
| `top-center`    | Top edge, centred |
| `bottom-center` | Bottom edge, centred |

## Priority colours

| Priority | Colour |
|----------|--------|
| 5 (max)  | 🔴 Red left border |
| 4 (high) | 🟠 Orange left border |
| 3 (default) | 🟡 Yellow left border |
| 2 (low)  | 🟢 Green left border |
| 1 (min)  | 🔵 Blue left border |

## Features

- Popups slide in from the edge, float above all MagicMirror modules (`z-index: 9999`)
- Animated progress bar drains over the timeout duration
- Manual ✕ close button on each popup
- Auto-reconnects to the SSE stream if the connection drops
