cmake_minimum_required(VERSION 3.25)

list(APPEND CMAKE_MODULE_PATH "${CMAKE_CURRENT_SOURCE_DIR}/cmake" "${CMAKE_CURRENT_SOURCE_DIR}/cmake_project")
include(PamplejuceVersion)
include(CPM)
include(PamplejuceMacOS)
include(JUCEDefaults)

set(PROJECT_NAME "MidiWorld")
set(PRODUCT_NAME "midi world")
set(COMPANY_NAME "ofsound")
set(BUNDLE_ID "com.ofsound.midiworld")
set(FORMATS Standalone AU VST3 AUv3)

set(CMAKE_POLICY_DEFAULT_CMP0141 NEW CACHE STRING "" FORCE)
set(CMAKE_MSVC_DEBUG_INFORMATION_FORMAT Embedded CACHE STRING "" FORCE)

project(${PROJECT_NAME} VERSION ${CURRENT_VERSION})

include(PamplejuceLog)

add_subdirectory(JUCE)
add_subdirectory(modules/clap-juce-extensions EXCLUDE_FROM_ALL)

juce_add_plugin("${PROJECT_NAME}"
    COMPANY_NAME "${COMPANY_NAME}"
    BUNDLE_ID "${BUNDLE_ID}"
    COPY_PLUGIN_AFTER_BUILD TRUE

    NEEDS_WEB_BROWSER TRUE
    NEEDS_WEBVIEW2 TRUE

    PLUGIN_MANUFACTURER_CODE Osnd
    PLUGIN_CODE MdWr
    FORMATS "${FORMATS}"

    IS_SYNTH FALSE
    NEEDS_MIDI_INPUT TRUE
    NEEDS_MIDI_OUTPUT FALSE
    IS_MIDI_EFFECT TRUE
    VST3_CATEGORIES Fx Instrument

    PRODUCT_NAME "${PRODUCT_NAME}")

add_library(SharedCode INTERFACE)

clap_juce_extensions_plugin(TARGET "${PROJECT_NAME}"
    CLAP_ID "${BUNDLE_ID}"
    CLAP_FEATURES note-effect analyzer)

include(SharedCodeDefaults)

file(GLOB_RECURSE SourceFiles CONFIGURE_DEPENDS
    "${CMAKE_CURRENT_SOURCE_DIR}/source/*.cpp"
    "${CMAKE_CURRENT_SOURCE_DIR}/source/*.h")
target_sources(SharedCode INTERFACE ${SourceFiles})

include(WebViewUI)
include(Assets)

if(TARGET WebViewUIBuild)
    add_dependencies(Assets WebViewUIBuild)
endif()

include(XcodePrettify)

target_compile_definitions(SharedCode
    INTERFACE
        JUCE_WEB_BROWSER=1
        JUCE_USE_CURL=1
        JUCE_VST3_CAN_REPLACE_VST2=0
        CMAKE_BUILD_TYPE="${CMAKE_BUILD_TYPE}"
        VERSION="${CURRENT_VERSION}"
        PRODUCT_NAME_WITHOUT_VERSION="midi world")

option(MIDI_WORLD_UI_DEV_SERVER "Load the Vite dev server in Debug builds" OFF)
if(MIDI_WORLD_UI_DEV_SERVER)
    target_compile_definitions(SharedCode INTERFACE MIDI_WORLD_UI_DEV_SERVER=1)
endif()

target_link_libraries(SharedCode
    INTERFACE
        Assets
        juce_audio_utils
        juce_audio_processors
        juce_gui_basics
        juce_gui_extra
        juce::juce_recommended_config_flags
        juce::juce_recommended_lto_flags
        juce::juce_recommended_warning_flags)

target_link_libraries("${PROJECT_NAME}" PRIVATE SharedCode)

# Intel IPP is intentionally omitted: midi world has no audio DSP.
include(Tests)

option(MIDI_WORLD_WARNINGS_AS_ERRORS "Treat warnings in owned targets as errors" ON)
if(MIDI_WORLD_WARNINGS_AS_ERRORS)
    if(MSVC)
        target_compile_options(SharedCode INTERFACE /WX)
        target_compile_options(Tests PRIVATE /WX)
    else()
        target_compile_options(SharedCode INTERFACE -Werror)
        target_compile_options(Tests PRIVATE -Werror)
    endif()
endif()

include(Benchmarks)
include(GitHubENV)
