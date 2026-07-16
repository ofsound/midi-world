cmake_minimum_required(VERSION 3.25)

list(APPEND CMAKE_MODULE_PATH "${CMAKE_CURRENT_SOURCE_DIR}/cmake" "${CMAKE_CURRENT_SOURCE_DIR}/cmake_project")
include(PamplejuceVersion)
include(CPM)

# The shared Pamplejuce helper forces a macOS deployment target, which is not
# valid when cross-compiling for iOS. Keep that helper unchanged and configure
# the iOS minimum here so a clean checkout remains reproducible.
if(CMAKE_SYSTEM_NAME STREQUAL "iOS")
    if(NOT CMAKE_OSX_DEPLOYMENT_TARGET)
        set(CMAKE_OSX_DEPLOYMENT_TARGET "15.0" CACHE STRING "Minimum supported iOS version")
    endif()

    set(CMAKE_XCODE_GENERATE_SCHEME OFF)
else()
    include(PamplejuceMacOS)
endif()

include(JUCEDefaults)

set(PROJECT_NAME "MidiWorld")
set(PRODUCT_NAME "midi world")
set(COMPANY_NAME "ofsound")
set(BUNDLE_ID "com.ofsound.midiworld")

# iOS ships a containing app with an embedded AUv3 extension. Desktop-only
# formats remain enabled for the normal macOS build.
if(CMAKE_SYSTEM_NAME STREQUAL "iOS")
    set(FORMATS Standalone AUv3)
    set(MIDI_WORLD_COPY_PLUGIN_AFTER_BUILD FALSE)
    set(MIDI_WORLD_TARGETED_DEVICE_FAMILY "2")
else()
    set(FORMATS Standalone AU VST3 AUv3)
    set(MIDI_WORLD_COPY_PLUGIN_AFTER_BUILD TRUE)
    set(MIDI_WORLD_TARGETED_DEVICE_FAMILY "1,2")
endif()

set(CMAKE_POLICY_DEFAULT_CMP0141 NEW CACHE STRING "" FORCE)
set(CMAKE_MSVC_DEBUG_INFORMATION_FORMAT Embedded CACHE STRING "" FORCE)

project(${PROJECT_NAME} VERSION ${CURRENT_VERSION})

include(PamplejuceLog)

add_subdirectory(JUCE)

# CLAP is a desktop format and its wrapper is not part of the iOS app.
if(NOT CMAKE_SYSTEM_NAME STREQUAL "iOS")
    add_subdirectory(modules/clap-juce-extensions EXCLUDE_FROM_ALL)
endif()

juce_add_plugin("${PROJECT_NAME}"
    ICON_BIG "${CMAKE_CURRENT_SOURCE_DIR}/packaging/icon.png"

    COMPANY_NAME "${COMPANY_NAME}"
    BUNDLE_ID "${BUNDLE_ID}"
    COPY_PLUGIN_AFTER_BUILD ${MIDI_WORLD_COPY_PLUGIN_AFTER_BUILD}

    TARGETED_DEVICE_FAMILY ${MIDI_WORLD_TARGETED_DEVICE_FAMILY}
    IPHONE_SCREEN_ORIENTATIONS
        UIInterfaceOrientationPortrait
        UIInterfaceOrientationPortraitUpsideDown
        UIInterfaceOrientationLandscapeLeft
        UIInterfaceOrientationLandscapeRight
    IPAD_SCREEN_ORIENTATIONS
        UIInterfaceOrientationPortrait
        UIInterfaceOrientationPortraitUpsideDown
        UIInterfaceOrientationLandscapeLeft
        UIInterfaceOrientationLandscapeRight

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

if(NOT CMAKE_SYSTEM_NAME STREQUAL "iOS")
    clap_juce_extensions_plugin(TARGET "${PROJECT_NAME}"
        CLAP_ID "${BUNDLE_ID}"
        CLAP_FEATURES note-effect analyzer)
endif()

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

# The desktop helper assigns plugin schemes to the macOS AudioPluginHost. On
# iOS, generate only the two useful device schemes without that executable.
if(CMAKE_SYSTEM_NAME STREQUAL "iOS")
    foreach(target Standalone AUv3)
        if(TARGET "${PROJECT_NAME}_${target}")
            set_target_properties("${PROJECT_NAME}_${target}" PROPERTIES
                FOLDER "Targets"
                XCODE_GENERATE_SCHEME ON)
        endif()
    endforeach()

    # The AUv3 is already signed before Xcode embeds it in the containing app.
    # Do not ask the copy phase to strip that signed extension.
    set_target_properties("${PROJECT_NAME}_Standalone" PROPERTIES
        XCODE_ATTRIBUTE_COPY_PHASE_STRIP NO)
else()
    include(XcodePrettify)
endif()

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
if(NOT CMAKE_SYSTEM_NAME STREQUAL "iOS")
    include(Tests)
endif()

option(MIDI_WORLD_WARNINGS_AS_ERRORS "Treat warnings in owned targets as errors" ON)
if(MIDI_WORLD_WARNINGS_AS_ERRORS)
    if(MSVC)
        target_compile_options(SharedCode INTERFACE /WX)
        if(TARGET Tests)
            target_compile_options(Tests PRIVATE /WX)
        endif()
    else()
        target_compile_options(SharedCode INTERFACE -Werror)
        if(TARGET Tests)
            target_compile_options(Tests PRIVATE -Werror)
        endif()
    endif()
endif()

if(NOT CMAKE_SYSTEM_NAME STREQUAL "iOS")
    include(Benchmarks)
endif()
include(GitHubENV)
