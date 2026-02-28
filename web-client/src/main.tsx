import 'leaflet/dist/leaflet.css';
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Auth0Provider } from "@auth0/auth0-react";

import "./index.css";
import App from "./App";

const auth0Domain = import.meta.env.VITE_AUTH0_DOMAIN || "dev-placeholder.auth0.com";
const auth0ClientId = import.meta.env.VITE_AUTH0_CLIENT_ID || "placeholder-client-id";
const auth0Audience = import.meta.env.VITE_AUTH0_AUDIENCE || "https://api.placeholder.com";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Auth0Provider
        domain={auth0Domain}
        clientId={auth0ClientId}
        authorizationParams={{
          redirect_uri: window.location.origin,
          audience: auth0Audience,
          scope: 'openid profile email',
        }}
        useRefreshTokens={true}
        cacheLocation="localstorage"
      >
        <App />
      </Auth0Provider>
    </BrowserRouter>
  </StrictMode>
);
