const button = document.getElementById("menu-btn");
const panel = document.getElementById("mobile-nav");

if (button && panel) {
  button.addEventListener("click", () => {
    const open = panel.classList.toggle("open");
    button.setAttribute("aria-expanded", open ? "true" : "false");
  });
  panel.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      panel.classList.remove("open");
      button.setAttribute("aria-expanded", "false");
    });
  });
}
