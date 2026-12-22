// FreeBoard's contact email, shown on the Privacy and Terms pages.
// Put your email between the quotes, e.g. "freeboard.help@gmail.com".
// Left empty, the pages point people to "Send a suggestion" in the app instead.
window.FB_CONTACT_EMAIL = "";

document.querySelectorAll('[data-contact]').forEach(function (el) {
  var e = window.FB_CONTACT_EMAIL;
  if (e) { el.innerHTML = '<a class="lg-contact" href="mailto:' + e + '">' + e + '</a>'; }
  else { el.innerHTML = 'the <strong>Send a suggestion</strong> form in the app (You → Send a suggestion)'; }
});
