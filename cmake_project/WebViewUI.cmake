# Builds the Svelte/Vite frontend and packages it as assets/webview/ui.zip.

set(WEBVIEW_UI_DIR "${CMAKE_CURRENT_SOURCE_DIR}/ui")
set(WEBVIEW_ZIP "${CMAKE_CURRENT_SOURCE_DIR}/assets/webview/ui.zip")

file(GLOB_RECURSE WEBVIEW_UI_SOURCE_TREE CONFIGURE_DEPENDS
    "${WEBVIEW_UI_DIR}/src/*")

set(WEBVIEW_UI_SOURCES
    ${WEBVIEW_UI_SOURCE_TREE}
    "${WEBVIEW_UI_DIR}/index.html"
    "${WEBVIEW_UI_DIR}/vite.config.js"
    "${WEBVIEW_UI_DIR}/svelte.config.js"
    "${WEBVIEW_UI_DIR}/package.json"
    "${WEBVIEW_UI_DIR}/package-lock.json")

find_program(NPM_EXECUTABLE npm)

if(NPM_EXECUTABLE)
    add_custom_command(
        OUTPUT "${WEBVIEW_ZIP}"
        COMMAND "${NPM_EXECUTABLE}" install --prefix "${WEBVIEW_UI_DIR}"
        COMMAND "${NPM_EXECUTABLE}" run build --prefix "${WEBVIEW_UI_DIR}"
        DEPENDS ${WEBVIEW_UI_SOURCES}
        WORKING_DIRECTORY "${CMAKE_CURRENT_SOURCE_DIR}"
        COMMENT "Building midi world WebView UI"
        VERBATIM)

    add_custom_target(WebViewUIBuild DEPENDS "${WEBVIEW_ZIP}")
else()
    message(WARNING "npm not found; the embedded WebView UI will not be rebuilt")
endif()
