const header = document.querySelector("[data-site-header]");

function updateHeader() {
  header?.classList.toggle("is-scrolled", window.scrollY > 12);
}

updateHeader();
window.addEventListener("scroll", updateHeader, { passive: true });

const demoPoster = document.querySelector("[data-youtube-playlist]");

demoPoster?.addEventListener("click", (event) => {
  const playlistId = demoPoster.dataset.youtubePlaylist;
  if (!/^[A-Za-z0-9_-]+$/.test(playlistId || "")) return;
  event.preventDefault();

  const iframe = document.createElement("iframe");
  iframe.src = `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(playlistId)}&autoplay=1&rel=0`;
  iframe.title = demoPoster.dataset.youtubeTitle || "Research demonstration playlist";
  iframe.loading = "eager";
  iframe.referrerPolicy = "strict-origin-when-cross-origin";
  iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
  iframe.allowFullscreen = true;

  demoPoster.replaceWith(iframe);
});
