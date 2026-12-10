// Tryworks design: theme switch, menu, tabs, copy buttons, table wrapping, page contents.

(function () {
	"use strict";

	var root = document.documentElement;
	var themeKey = root.dataset.themeKey || "tryworks-theme";

	function currentTheme() {
		if (root.dataset.theme) return root.dataset.theme;
		return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
	}

	// The browser chrome follows the chosen theme, not just the OS setting.
	function syncThemeColor() {
		var meta = document.querySelector('meta[name="theme-color"]');
		if (!meta || typeof getComputedStyle !== "function") return;
		var bg = getComputedStyle(root).getPropertyValue("--bg").trim();
		meta.setAttribute("content", bg || (currentTheme() === "dark" ? "#12171c" : "#e9ece6"));
	}

	function ready() {
		syncThemeColor();
		// ---- theme: the button switches between light and dark and remembers the choice
		var themeBtn = document.getElementById("theme-toggle");
		if (themeBtn) {
			themeBtn.addEventListener("click", function () {
				var next = currentTheme() === "dark" ? "light" : "dark";
				root.dataset.theme = next;
				syncThemeColor();
				try {
					localStorage.setItem(themeKey, next);
				} catch (e) {}
			});
		}

		// ---- the book contents collapse to their summary on narrow screens
		var bookNav = document.querySelector("details.book-nav[data-collapse-mobile]");
		if (bookNav && window.matchMedia("(max-width: 60rem)").matches) bookNav.open = false;

		// ---- menu: on narrow screens the button shows and hides the page list
		var menuBtn = document.getElementById("menu-toggle");
		var nav = document.getElementById("site-nav");
		if (menuBtn && nav) {
			menuBtn.addEventListener("click", function () {
				var open = menuBtn.getAttribute("aria-expanded") !== "true";
				menuBtn.setAttribute("aria-expanded", String(open));
				document.body.classList.toggle("menu-open", open);
				// The revealed links sit before the button in the DOM, so move
				// focus forward into them instead of leaving it behind them.
				if (open) {
					var first = nav.querySelector("a");
					if (first) first.focus();
				}
			});
			document.addEventListener("keydown", function (e) {
				if (e.key !== "Escape" || menuBtn.getAttribute("aria-expanded") !== "true") return;
				menuBtn.setAttribute("aria-expanded", "false");
				document.body.classList.remove("menu-open");
				menuBtn.focus();
			});
		}

		// ---- tabs (arrow keys, Home and End move between them)
		document.querySelectorAll("[data-tabs]").forEach(function (box) {
			var tabs = Array.prototype.slice.call(box.querySelectorAll('[role="tab"]'));
			function select(tab) {
				tabs.forEach(function (t) {
					var on = t === tab;
					t.setAttribute("aria-selected", String(on));
					t.tabIndex = on ? 0 : -1;
					document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
				});
			}
			tabs.forEach(function (tab, i) {
				tab.addEventListener("click", function () {
					select(tab);
				});
				tab.addEventListener("keydown", function (e) {
					var keys = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 };
					if (!(e.key in keys)) return;
					var j = keys[e.key];
					e.preventDefault();
					var next = tabs[(j + tabs.length) % tabs.length];
					select(next);
					next.focus();
				});
			});
		});

		// ---- one copy control on every code block, with a stable announcement
		var copyStatus = document.createElement("span");
		copyStatus.className = "visually-hidden";
		copyStatus.setAttribute("role", "status");
		if (document.body) document.body.appendChild(copyStatus);
		document.querySelectorAll(".prose pre, pre.cmd, pre.code-with-copy, .book-appendix pre").forEach(function (pre) {
			if (pre.querySelector(".copy-btn")) return;
			var btn = document.createElement("button");
			btn.type = "button";
			btn.className = "copy-btn";
			btn.textContent = "Copy";
			// The button words are English; say so on a page in another language.
			if (!/^en\b/i.test(document.documentElement.lang || "en")) btn.lang = "en";
			btn.addEventListener("click", function () {
				var text = (pre.querySelector("code") || pre).textContent.trim();
				var show = function (label) {
					btn.textContent = label;
					copyStatus.textContent = label === "Copied" ? "Copied to clipboard." : "Could not copy to clipboard.";
					btn.classList.toggle("copied", label === "Copied");
					setTimeout(function () {
						btn.textContent = "Copy";
						btn.classList.remove("copied");
					}, 1600);
				};
				var failed = function () {
					show("Copy failed");
				};
				if (!navigator.clipboard) return failed();
				navigator.clipboard.writeText(text).then(function () {
					show("Copied");
				}, failed);
			});
			pre.appendChild(btn);
		});

		var prose = document.querySelector(".prose");
		if (!prose) return;

		// ---- a numbered list that starts after a command keeps counting
		prose.querySelectorAll("ol[start]").forEach(function (ol) {
			var start = parseInt(ol.getAttribute("start"), 10);
			if (start > 1) ol.style.counterReset = "li " + (start - 1);
		});

		// ---- tables scroll on narrow screens; a matrix of marks gets centred cells
		prose.querySelectorAll("table").forEach(function (table) {
			if (!table.closest(".table-wrap, .table-scroll")) {
				var wrap = document.createElement("div");
				wrap.className = "table-scroll";
				table.parentNode.insertBefore(wrap, table);
				wrap.appendChild(table);
			}
			var cells = table.querySelectorAll("td:not(:first-child)");
			var marks = Array.prototype.filter.call(cells, function (td) {
				return td.textContent.trim().length <= 14 && !td.querySelector("code, a");
			});
			if (cells.length > 8 && marks.length === cells.length) {
				table.classList.add("matrix");
				cells.forEach(function (td) {
					if (/^(yes|sim)$/.test(td.textContent.trim())) td.classList.add("yes");
				});
			}
		});

		// ---- "On this page", for pages with two sections or more (the hasToc filter)
		var toc = document.getElementById("toc");
		var mobileToc = document.querySelector(".toc-mobile");
		var heads = prose.querySelectorAll("h2[id]");
		if ((!toc && !mobileToc) || heads.length < 2) return;
		var list = toc && toc.querySelector("ol");
		var mobileList = mobileToc && mobileToc.querySelector("ol");
		var links = [];
		heads.forEach(function (h) {
			var label = h.cloneNode(true);
			label.querySelectorAll(".header-anchor").forEach(function (anchor) {
				anchor.remove();
			});
			var linksHere = [];
			[list, mobileList].forEach(function (target) {
				if (!target) return;
				var li = document.createElement("li");
				var a = document.createElement("a");
				a.href = "#" + h.id;
				a.textContent = label.textContent.trim();
				li.appendChild(a);
				target.appendChild(li);
				linksHere.push(a);
			});
			links.push(linksHere[0]);
		});
		if (toc) toc.hidden = false;
		if (mobileToc) mobileToc.hidden = false;
		if (!("IntersectionObserver" in window)) return;
		var observer = new IntersectionObserver(
			function (entries) {
				entries.forEach(function (entry) {
					if (!entry.isIntersecting) return;
					links.forEach(function (a) {
						a.classList.toggle("active", a.getAttribute("href") === "#" + entry.target.id);
					});
				});
			},
			{ rootMargin: "-15% 0px -70% 0px" },
		);
		heads.forEach(function (h) {
			observer.observe(h);
		});
	}

	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready);
	else ready();
})();
