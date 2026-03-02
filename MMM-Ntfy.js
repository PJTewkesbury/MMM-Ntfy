Module.register("MMM-Ntfy", {
    defaults: {
        server: "ntfy.rewky.pw",
        topic: "Tewky",
        useSSL: true,
        notificationTimeout: 10000, // ms before popup disappears, 0 = stay forever
        animationDuration: 400,     // ms for slide-in / fade-out animation
        popupPosition: "top-right", // top-right | top-left | bottom-right | bottom-left | top-center | bottom-center
        maxPopups: 5,               // max visible popups stacked at once
    },

    requiresVersion: "2.1.0",

    start() {
        Log.info(`[MMM-Ntfy] Starting. Connecting to ${this.config.server}/${this.config.topic}`);
        this.popupContainer = null;
        this.activePopups = [];
        this.createPopupContainer();

        this.sendSocketNotification("NTFY_CONNECT", {
            server: this.config.server,
            topic: this.config.topic,
            useSSL: this.config.useSSL,
        });
    },

    getStyles() {
        return ["MMM-Ntfy.css"];
    },

    // getDom returns an empty invisible element — we manage our own DOM
    getDom() {
        const el = document.createElement("div");
        el.style.display = "none";
        return el;
    },

    socketNotificationReceived(notification, payload) {
        if (notification === "NTFY_MESSAGE") {
            this.showPopup(payload);
        }
    },

    createPopupContainer() {
        const existing = document.getElementById("mmm-ntfy-container");
        if (existing) existing.remove();

        const container = document.createElement("div");
        container.id = "mmm-ntfy-container";
        container.className = `mmm-ntfy-container mmm-ntfy-pos-${this.config.popupPosition}`;
        document.body.appendChild(container);
        this.popupContainer = container;
    },

    showPopup(msg) {
        if (!this.popupContainer) this.createPopupContainer();

        // Enforce max popups
        while (this.activePopups.length >= this.config.maxPopups) {
            const oldest = this.activePopups.shift();
            this.dismissPopup(oldest, true);
        }

        const priority = parseInt(msg.priority) || 3;
        const title = msg.title || this.config.topic;
        const message = msg.message || "";
        const tags = msg.tags || [];
        const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

        const popup = document.createElement("div");
        popup.className = `mmm-ntfy-popup mmm-ntfy-priority-${priority}`;

        // Progress bar (only if auto-dismiss is on)
        if (this.config.notificationTimeout > 0) {
            const bar = document.createElement("div");
            bar.className = "mmm-ntfy-progress";
            const fill = document.createElement("div");
            fill.className = "mmm-ntfy-progress-fill";
            fill.style.animationDuration = `${this.config.notificationTimeout}ms`;
            bar.appendChild(fill);
            popup.appendChild(bar);
        }

        // Header row
        const header = document.createElement("div");
        header.className = "mmm-ntfy-popup-header";

        const iconEl = document.createElement("span");
        iconEl.className = "mmm-ntfy-popup-icon";
        iconEl.textContent = this.priorityIcon(priority);

        const titleEl = document.createElement("span");
        titleEl.className = "mmm-ntfy-popup-title";
        titleEl.textContent = title;

        const metaEl = document.createElement("span");
        metaEl.className = "mmm-ntfy-popup-meta";
        metaEl.textContent = time;

        const closeBtn = document.createElement("button");
        closeBtn.className = "mmm-ntfy-close";
        closeBtn.textContent = "✕";
        closeBtn.addEventListener("click", () => this.dismissPopup(popup, false));

        header.appendChild(iconEl);
        header.appendChild(titleEl);
        header.appendChild(metaEl);
        header.appendChild(closeBtn);
        popup.appendChild(header);

        // Message body
        if (message) {
            const body = document.createElement("div");
            body.className = "mmm-ntfy-popup-body";
            body.textContent = message;
            popup.appendChild(body);
        }

        // Tags
        if (tags.length > 0) {
            const tagsEl = document.createElement("div");
            tagsEl.className = "mmm-ntfy-popup-tags";
            tags.forEach(tag => {
                const t = document.createElement("span");
                t.className = "mmm-ntfy-popup-tag";
                t.textContent = tag;
                tagsEl.appendChild(t);
            });
            popup.appendChild(tagsEl);
        }

        // Insert at top or bottom depending on position
        const isBottom = this.config.popupPosition.startsWith("bottom");
        if (isBottom) {
            this.popupContainer.appendChild(popup);
        } else {
            this.popupContainer.insertBefore(popup, this.popupContainer.firstChild);
        }

        this.activePopups.push(popup);

        // Trigger slide-in on next frame
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                popup.classList.add("mmm-ntfy-popup-visible");
            });
        });

        // Auto-dismiss
        if (this.config.notificationTimeout > 0) {
            popup._dismissTimer = setTimeout(() => {
                this.dismissPopup(popup, false);
            }, this.config.notificationTimeout);
        }
    },

    dismissPopup(popup, immediate) {
        if (!popup || popup._dismissing) return;
        popup._dismissing = true;

        if (popup._dismissTimer) {
            clearTimeout(popup._dismissTimer);
        }

        this.activePopups = this.activePopups.filter(p => p !== popup);

        if (immediate) {
            popup.remove();
            return;
        }

        popup.classList.remove("mmm-ntfy-popup-visible");
        popup.classList.add("mmm-ntfy-popup-hiding");

        setTimeout(() => {
            popup.remove();
        }, this.config.animationDuration);
    },

    priorityIcon(p) {
        p = parseInt(p) || 3;
        if (p >= 5) return "🔴";
        if (p === 4) return "🟠";
        if (p === 3) return "🟡";
        if (p === 2) return "🟢";
        return "⚪";
    },
});
