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

    connectToNtfy({ server, topic, useSSL }) {
        if (this.sseRequest) {
            this.sseRequest.destroy();
            this.sseRequest = null;
        }

        const protocol = useSSL ? "https" : "http";
        const url = `${protocol}://${server}/${topic}/sse`;

        console.log(`[MMM-Ntfy] Connecting to ${url}`);

        const lib = useSSL ? https : http;
        let buffer = "";
        let lastEventId = null;      // tracks the most recent message ID across reconnects
        const seenIds = new Set();   // deduplication safety net

        const connect = () => {
            const headers = {
                "Accept": "text/event-stream",
                "Cache-Control": "no-cache",
            };

            // Tell ntfy to only send messages AFTER the last one we saw.
            // This prevents replaying already-displayed messages on reconnect.
            if (lastEventId) {
                headers["Last-Event-ID"] = lastEventId;
            }

            const req = lib.get(url, { headers }, (res) => {
                if (res.statusCode !== 200) {
                    console.error(`[MMM-Ntfy] Unexpected status: ${res.statusCode}`);
                    this.sendSocketNotification("NTFY_DISCONNECTED", {});
                    setTimeout(connect, 5000);
                    return;
                }

                console.log(`[MMM-Ntfy] Connected to ntfy SSE stream.`);
                this.sendSocketNotification("NTFY_CONNECTED", {});

                res.setEncoding("utf8");

                res.on("data", (chunk) => {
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
                                    const msgId = parsed.id;

                                    // Skip if we've already forwarded this message ID
                                    if (msgId && seenIds.has(msgId)) {
                                        console.log(`[MMM-Ntfy] Skipping duplicate message id=${msgId}`);
                                    } else {
                                        if (msgId) {
                                            seenIds.add(msgId);
                                            lastEventId = msgId;

                                            // Keep seenIds from growing unbounded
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
                                    }
                                }
                            } catch (e) {
                                console.error("[MMM-Ntfy] Failed to parse SSE data:", e.message);
                            }
                            eventData = "";
                        }
                    }
                });

                res.on("end", () => {
                    console.warn("[MMM-Ntfy] SSE stream ended. Reconnecting in 5s...");
                    this.sendSocketNotification("NTFY_DISCONNECTED", {});
                    setTimeout(connect, 5000);
                });

                res.on("error", (err) => {
                    console.error("[MMM-Ntfy] Stream error:", err.message);
                    this.sendSocketNotification("NTFY_DISCONNECTED", {});
                    setTimeout(connect, 5000);
                });
            });

            req.on("error", (err) => {
                console.error("[MMM-Ntfy] Request error:", err.message);
                this.sendSocketNotification("NTFY_DISCONNECTED", {});
                setTimeout(connect, 5000);
            });

            req.setTimeout(0); // no timeout for SSE
            this.sseRequest = req;
        };

        connect();
    },

    stop() {
        if (this.sseRequest) {
            this.sseRequest.destroy();
        }
    },
});