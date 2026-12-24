// Small enhancements for the public pages. Every page still works without this file.
const root = document.documentElement;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Mobile menu
const button = document.querySelector<HTMLButtonElement>("#menu-button");
const nav = document.querySelector<HTMLElement>("#site-nav");
if (button && nav) {
  root.classList.add("js");
  nav.dataset.open = "false";
  const setOpen = (open: boolean) => {
    nav.dataset.open = String(open);
    button.setAttribute("aria-expanded", String(open));
  };
  button.addEventListener("click", () => setOpen(nav.dataset.open !== "true"));
  nav.addEventListener("click", (event) => {
    if ((event.target as HTMLElement).closest("a")) setOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setOpen(false);
  });
}

// Header: transparent at the top, dark and blurred once the page scrolls
const header = document.querySelector<HTMLElement>("#site-header");
const onScroll = () => header?.classList.toggle("is-scrolled", window.scrollY > 8);
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();

// Active navigation link: by page, and on the home page by the section in view
const links = new Map<string, HTMLElement>();
document.querySelectorAll<HTMLElement>("[data-nav]").forEach((link) => links.set(link.dataset.nav ?? "", link));
const setActive = (name: string) => links.forEach((link, key) => (key === name ? link.setAttribute("aria-current", "true") : link.removeAttribute("aria-current")));
const path = window.location.pathname;
if (path.startsWith("/about")) setActive("about");
else if (path === "/") {
  setActive("home");
  const sections = ["product", "features", "pricing", "faq", "contact"].flatMap((id) => {
    const element = document.getElementById(id);
    return element ? [element] : [];
  });
  const names: Record<string, string> = { product: "about", features: "features", pricing: "pricing", faq: "faq", contact: "contact" };
  const spy = () => {
    const line = window.scrollY + window.innerHeight * 0.35;
    let current = "home";
    for (const section of sections) {
      if (section.offsetTop <= line) current = section.id === "product" ? "home" : (names[section.id] ?? "home");
    }
    setActive(current);
  };
  window.addEventListener("scroll", spy, { passive: true });
  spy();
}

// Reveal sections as they come into view
const items = document.querySelectorAll<HTMLElement>("[data-reveal]");
if (items.length > 0 && "IntersectionObserver" in window && !reduceMotion) {
  root.classList.add("js");
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      }
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
  );
  items.forEach((item) => observer.observe(item));
}
