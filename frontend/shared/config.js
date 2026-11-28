const API_LIVE = {
  "oneira.cc": "api.oneira.cc",
  "www.oneira.cc": "api.oneira.cc"
};
const API_PAGE_HOST = String(location.hostname || "").toLowerCase();
const API_IS_LIVE = Object.prototype.hasOwnProperty.call(API_LIVE, API_PAGE_HOST);
const API_HOST = API_IS_LIVE ? API_LIVE[API_PAGE_HOST] : location.host;
const API_HTTP = (API_IS_LIVE || location.protocol === "https:") ? "https" : "http";
const API_WS = API_HTTP === "https" ? "wss" : "ws";

(function () {
  const httpFrom = "https://" + API_HOST;
  const httpTo = API_HTTP + "://" + API_HOST;
  const wsFrom = "wss://" + API_HOST;
  const wsTo = API_WS + "://" + API_HOST;
  if (httpFrom !== httpTo) {
    const nativeFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      if (typeof input === "string" && input.indexOf(httpFrom) === 0) {
        input = httpTo + input.slice(httpFrom.length);
      }
      return nativeFetch(input, init);
    };
  }
  if (wsFrom !== wsTo) {
    const NativeWS = window.WebSocket;
    function WrappedWS(url, protocols) {
      if (typeof url === "string" && url.indexOf(wsFrom) === 0) {
        url = wsTo + url.slice(wsFrom.length);
      }
      if (arguments.length > 1) return new NativeWS(url, protocols);
      return new NativeWS(url);
    }
    WrappedWS.prototype = NativeWS.prototype;
    WrappedWS.CONNECTING = NativeWS.CONNECTING;
    WrappedWS.OPEN = NativeWS.OPEN;
    WrappedWS.CLOSING = NativeWS.CLOSING;
    WrappedWS.CLOSED = NativeWS.CLOSED;
    window.WebSocket = WrappedWS;
  }
})();
