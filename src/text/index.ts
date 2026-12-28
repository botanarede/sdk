/**
 * `@botanarede/sdk/text`: the default text catalogue. Every user-visible string the SDK renders comes from a prop or
 * from here. A leaf module: it imports `zod` and itself only, with no I/O and no framework.
 */

/** The locale of {@link DEFAULT_TEXT_CATALOGUE}. */
export const DEFAULT_TEXT_LOCALE = "en";

/** Default strings by stable key. `{name}` marks a value that {@link uiText} fills in. */
export const DEFAULT_TEXT_CATALOGUE = Object.freeze({
  "ui.albums.empty": "No albums yet.",
  "ui.albums.label": "Albums",
  "ui.albums.loading": "Loading albums…",
  "ui.albums.preview": "Preview",
  "ui.albums.view": "View album",
  "ui.carousel.empty": "No slides configured.",
  "ui.carousel.goTo": "Go to slide {number}",
  "ui.carousel.label": "Hero carousel",
  "ui.carousel.loading": "Loading carousel…",
  "ui.carousel.next": "Next slide",
  "ui.carousel.pause": "Pause slides",
  "ui.carousel.play": "Play slides",
  "ui.carousel.position": "Slide {current} of {total}",
  "ui.carousel.previous": "Previous slide",
  "ui.carousel.slide": "slide",
  "ui.carousel.slides": "Slide navigation",
  "ui.contact.discard": "Discard the information you entered?",
  "ui.contact.email": "Email: ",
  "ui.contact.empty": "No contact information configured.",
  "ui.contact.label": "Contact",
  "ui.contact.loading": "Loading contact form…",
  "ui.contact.whatsapp": "WhatsApp: ",
  "ui.dialog.close": "Close",
  "ui.dialog.open": "Open",
  "ui.events.empty": "No events to display.",
  "ui.events.label": "Events",
  "ui.events.loading": "Loading events…",
  "ui.faq.empty": "No questions yet.",
  "ui.faq.label": "Frequently asked questions",
  "ui.faq.loading": "Loading questions…",
  "ui.footer.empty": "No footer content configured.",
  "ui.footer.hours": "Opening hours",
  "ui.footer.links": "Links",
  "ui.footer.loading": "Loading footer…",
  "ui.footer.map": "Map",
  "ui.footer.rights": "All rights reserved.",
  "ui.footer.social": "Social",
  "ui.form.failed": "The form could not be sent",
  "ui.form.full": "full",
  "ui.form.loading": "Loading form…",
  "ui.form.select": "Select…",
  "ui.form.send": "Send",
  "ui.form.sending": "Sending…",
  "ui.form.sent": "Sent. Thank you!",
  "ui.form.submit": "Submit",
  "ui.gallery.empty": "No photos available.",
  "ui.gallery.label": "Photo Gallery",
  "ui.gallery.loading": "Loading photos…",
  "ui.gallery.showMore": "Show more",
  "ui.items.details": "Details",
  "ui.items.empty": "No items to display.",
  "ui.items.images": "Item images",
  "ui.items.imagesOf": "{heading} images",
  "ui.items.label": "Items",
  "ui.items.loading": "Loading items…",
  "ui.items.nextImage": "Next image",
  "ui.items.previousImage": "Previous image",
  "ui.lunch.empty": "No content available.",
  "ui.lunch.label": "Lunch",
  "ui.lunch.preview": "Preview",
  "ui.lunch.video": "Video",
  "ui.markdown.error": "[Markdown Error] {message}",
  "ui.media.empty": "No media available.",
  "ui.media.label": "Media",
  "ui.media.loading": "Loading media…",
  "ui.media.play": "Play {title}",
  "ui.members.empty": "No members to display.",
  "ui.members.instagram": "{name} on Instagram",
  "ui.members.label": "Members",
  "ui.members.loading": "Loading members…",
  "ui.menu.empty": "No menu pages available.",
  "ui.menu.fullscreen": "Fullscreen",
  "ui.menu.fullscreenDialog": "Menu fullscreen",
  "ui.menu.label": "Menu",
  "ui.menu.loading": "Loading menu…",
  "ui.menu.nextButton": "Next →",
  "ui.menu.nextPage": "Next page",
  "ui.menu.page": "Menu page {page}",
  "ui.menu.pageBackSuffix": " (back)",
  "ui.menu.pages": "Menu page navigation",
  "ui.menu.previousButton": "← Prev",
  "ui.menu.previousPage": "Previous page",
  "ui.menu.showBack": "Show Back",
  "ui.menu.showFront": "Show Front",
  "ui.menuList.empty": "No items to display.",
  "ui.nav.close": "Close",
  "ui.nav.language": "Language",
  "ui.nav.main": "Main",
  "ui.nav.menu": "Menu",
  "ui.notFound.home": "Back to the home page",
  "ui.notFound.message": "The page you are looking for does not exist.",
  "ui.notFound.title": "Page not found",
  "ui.page.empty": "No content available.",
  "ui.page.loading": "Loading content…",
  "ui.radar.empty": "No articles available.",
  "ui.radar.label": "Radar",
  "ui.radar.loading": "Loading articles…",
  "ui.section.error": "[CMS Error] {message}",
  "ui.state.loading": "Loading…",
  "ui.tabs.empty": "No tabs configured.",
  "ui.tabs.label": "Contact tabs",
  "ui.tabs.loading": "Loading tabs…",
  "ui.toast.dismiss": "Dismiss",
});

export type TextKey = keyof typeof DEFAULT_TEXT_CATALOGUE;

/** Replacement strings by key; an omitted key keeps the default. */
export type TextOverrides = Readonly<Partial<Record<TextKey, string>>>;

let active: TextOverrides | undefined;

/**
 * Sets the site's replacements that {@link uiText} applies when a call gives none, and returns the previous ones. The
 * render engine sets it around a synchronous server render and in the browser runtime, where a page has one locale.
 */
export function setUiTextOverrides(overrides: TextOverrides | undefined): TextOverrides | undefined {
  const previous = active;
  active = overrides;
  return previous;
}

/** The string for `key`: the override or the default, with each `{name}` found in `values` filled in. */
export function uiText(
  key: TextKey,
  overrides?: TextOverrides,
  values?: Readonly<Record<string, string | number>>,
): string {
  const text = overrides?.[key] ?? active?.[key] ?? DEFAULT_TEXT_CATALOGUE[key];
  if (values === undefined) return text;
  return text.replace(/\{(\w+)\}/g, (marker, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : marker,
  );
}
