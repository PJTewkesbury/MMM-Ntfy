const NodeHelper = require("node_helper");
const https = require("https");
const http = require("http");

module.exports = NodeHelper.create({
    start() {
        console.log(`[MMM-Ntfy] Node helper started.`);
        this.sseRequest = null;
    },

    socketNotificationReceived(notification, payload) {
        if (notification === "NTFY_CONNECT") {
            this.connectToNtfy(payload);
        }
    },

    connectToNtfy({ server, topic, token, useSSL }) {
        if (this.sseRequest) {
            this.sseRequest.destroy();
            this.sseRequest = null;
        }

        const protocol = useSSL ? "https" : "http";
        const url = `${protocol}://${server}/${topic}/sse`;
        const pollUrl = `${protocol}://${server}/${topic}/json?poll=1&since=12h`;

        console.log(`[MMM-Ntfy] Connecting to ${url}`);

        const lib = useSSL ? https : http;
        let buffer = "";
        let lastEventId = null;      // tracks the most recent message ID across reconnects
        const seenIds = new Set();   // deduplication safety net
        let reconnectTimeout = null;

        const connect = () => {
            if (reconnectTimeout) {
                clearTimeout(reconnectTimeout);
                reconnectTimeout = null;
            }

            const headers = {
                "Accept": "text/event-stream",
                "Cache-Control": "no-cache",
            };

            if (token) {
                headers["Authorization"] = `Bearer ${token}`;
            }

            if (lastEventId) {
                headers["Last-Event-ID"] = lastEventId;
            }

            const req = lib.get(url, { headers }, (res) => {
                if (res.statusCode !== 200) {
                    console.error(`[MMM-Ntfy] Unexpected status: ${res.statusCode}`);
                    scheduleReconnect();
                    return;
                }

                console.log(`[MMM-Ntfy] Connected to ntfy SSE stream.`);
                this.sendSocketNotification("NTFY_CONNECTED", {});

                res.setEncoding("utf8");

                res.on("data", (chunk) => {
                    // Any data received (even heartbeats) resets the inactivity timer
                    req.setTimeout(45000); 

                    buffer += chunk;
                    const lines = buffer.split("\n");
                    buffer = lines.pop(); // keep incomplete line

                    let eventData = "";
                    for (const line of lines) {
                        if (line.startsWith("data:")) {
                            eventData = line.slice(5).trim();
                        } else if (line === "" && eventData) {
                            try {
                                const parsed = JSON.parse(eventData);
                                if (parsed.event === "message") {
                                    handleMessage(parsed);
                                }
                            } catch (e) {
                                console.error("[MMM-Ntfy] Failed to parse SSE data:", e.message);
                            }
                            eventData = "";
                        }
                    }
                });

                res.on("end", () => {
                    console.warn("[MMM-Ntfy] SSE stream ended.");
                    scheduleReconnect();
                });

                res.on("error", (err) => {
                    console.error("[MMM-Ntfy] Stream error:", err.message);
                    scheduleReconnect();
                });
            });

            req.on("error", (err) => {
                console.error("[MMM-Ntfy] Request error:", err.message);
                scheduleReconnect();
            });

            // Set a timeout for the request itself. 
            // ntfy sends a newline heartbeat every ~15s. 
            // If we see nothing for 45s, the connection is likely dead.
            req.setTimeout(45000, () => {
                console.warn("[MMM-Ntfy] SSE connection timed out (no heartbeat). Reconnecting...");
                req.destroy();
                scheduleReconnect();
            });

            this.sseRequest = req;
        };

        const handleMessage = (parsed) => {
            const msgId = parsed.id;
            if (msgId && seenIds.has(msgId)) return;

            if (msgId) {
                seenIds.add(msgId);
                lastEventId = msgId;
                if (seenIds.size > 200) {
                    const first = seenIds.values().next().value;
                    seenIds.delete(first);
                }
            }

            console.log(`[MMM-Ntfy] New message id=${msgId}: ${parsed.message}`);
            this.sendSocketNotification("NTFY_MESSAGE", {
                title: parsed.title || topic,
                message: parsed.message,
                priority: parsed.priority || 3,
                tags: parsed.tags || [],
                id: msgId,
                time: parsed.time,
            });
        };

        const scheduleReconnect = () => {
            if (reconnectTimeout) return;
            this.sendSocketNotification("NTFY_DISCONNECTED", {});
            reconnectTimeout = setTimeout(() => {
                reconnectTimeout = null;
                connect();
            }, 5000);
        };

        const fetchMissed = () => {
            console.log(`[MMM-Ntfy] Fetching missed messages from last 12h...`);
            const headers = {};
            if (token) {
                headers["Authorization"] = `Bearer ${token}`;
            }
            lib.get(pollUrl, { headers }, (res) => {
                let data = "";
                res.on("data", (chunk) => data += chunk);
                res.on("end", () => {
                    try {
                        const messages = data.split("\n").filter(l => l.trim()).map(l => JSON.parse(l));
                        messages.forEach(m => {
                            if (m.event === "message") handleMessage(m);
                        });
                    } catch (e) {
                        console.error("[MMM-Ntfy] Failed to fetch missed messages:", e.message);
                    }
                });
            }).on("error", (err) => {
                console.error("[MMM-Ntfy] Missed messages fetch error:", err.message);
            });
        };

        fetchMissed();
        connect();
    },

    stop() {
        if (this.sseRequest) {
            this.sseRequest.destroy();
        }
    },
});