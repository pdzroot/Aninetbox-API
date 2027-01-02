const APP_ORIGIN = "https://aninetboxapi.up.railway.app";

export default {
  fetch(request) {
    const { pathname, search } = new URL(request.url);
    // 307 keeps the method and body, so API calls keep working.
    return Response.redirect(APP_ORIGIN + pathname + search, 307);
  },
};
