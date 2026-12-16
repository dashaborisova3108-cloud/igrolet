    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        android.net.Uri uri = request.getUrl();
        String path = uri.getPath();
        if (request.isForMainFrame() || !"GET".equals(request.getMethod())
                || !"https".equals(uri.getScheme())
                || !"varsity-crewman-collage.ngrok-free.dev".equals(uri.getAuthority())
                || path == null || !(path.endsWith(".js") || path.endsWith(".mjs") || path.endsWith(".css"))) {
            return super.shouldInterceptRequest(view, request);
        }

        java.net.HttpURLConnection connection = null;
        try {
            connection = (java.net.HttpURLConnection) new java.net.URL(uri.toString()).openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(10000);
            connection.setReadTimeout(20000);
            connection.setRequestProperty("ngrok-skip-browser-warning", "true");
            connection.setRequestProperty("Accept-Encoding", "identity");
            int status = connection.getResponseCode();
            String type = connection.getContentType();
            if (status == 200 && type != null) {
                String mime = type.split(";")[0].trim();
                boolean valid = path.endsWith(".css") ? "text/css".equals(mime)
                        : "text/javascript".equals(mime) || "application/javascript".equals(mime);
                if (valid) {
                    // WebView closes the response stream when it finishes reading.
                    return new WebResourceResponse(mime, "UTF-8", connection.getInputStream());
                }
            }
        } catch (java.io.IOException error) {
            Log.w(TAG, "WebView resource request failed", error);
        }
        if (connection != null) connection.disconnect();
        return super.shouldInterceptRequest(view, request);
    }
