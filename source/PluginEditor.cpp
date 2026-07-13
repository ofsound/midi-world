#include "PluginEditor.h"
#include "WebViewResourceProvider.h"

namespace
{
constexpr int defaultEditorWidth = 1100;
constexpr int defaultEditorHeight = 680;
constexpr int maxEventsPerUiTick = 256;
}

PluginEditor::PluginEditor (PluginProcessor& pluginProcessor)
    : AudioProcessorEditor (&pluginProcessor),
      processorRef (pluginProcessor)
{
#if JUCE_WEB_BROWSER
    processorRef.discardPendingMidiEvents();
    webView = std::make_unique<juce::WebBrowserComponent> (WebViewResources::makeBrowserOptions());
    addAndMakeVisible (*webView);

   #if JUCE_DEBUG && defined (MIDI_WORLD_UI_DEV_SERVER)
    webView->goToURL ("http://localhost:5174");
   #else
    webView->goToURL (juce::WebBrowserComponent::getResourceProviderRoot());
   #endif

    startTimerHz (60);
#else
    fallbackLabel.setText ("WebView support is unavailable.", juce::dontSendNotification);
    fallbackLabel.setJustificationType (juce::Justification::centred);
    addAndMakeVisible (fallbackLabel);
#endif

    setResizable (true, true);
    setResizeLimits (720, 440, 2400, 1600);
    setSize (defaultEditorWidth, defaultEditorHeight);
}

PluginEditor::~PluginEditor()
{
    stopTimer();
}

void PluginEditor::paint (juce::Graphics& graphics)
{
    graphics.fillAll (juce::Colour { 0xff07090d });
}

void PluginEditor::resized()
{
#if JUCE_WEB_BROWSER
    if (webView != nullptr)
        webView->setBounds (getLocalBounds());
#else
    fallbackLabel.setBounds (getLocalBounds());
#endif
}

juce::var PluginEditor::midiEventToVar (const PluginProcessor::MidiEvent& event) const
{
    auto object = std::make_unique<juce::DynamicObject>();
    const auto type = [event]
    {
        switch (event.type)
        {
            case PluginProcessor::MidiEventType::noteOn: return "noteon";
            case PluginProcessor::MidiEventType::noteOff: return "noteoff";
            case PluginProcessor::MidiEventType::controller: return "cc";
            case PluginProcessor::MidiEventType::allNotesOff: return "allnotesoff";
        }

        return "unknown";
    }();

    object->setProperty ("type", type);
    object->setProperty ("channel", static_cast<int> (event.channel));
    object->setProperty ("sampleOffset", event.sampleOffset);
    object->setProperty ("samplePosition", static_cast<juce::int64> (event.samplePosition));

    if (event.type == PluginProcessor::MidiEventType::noteOn
        || event.type == PluginProcessor::MidiEventType::noteOff)
    {
        object->setProperty ("note", static_cast<int> (event.data1));
        object->setProperty ("velocity", static_cast<int> (event.data2));
    }
    else if (event.type == PluginProcessor::MidiEventType::controller)
    {
        object->setProperty ("cc", static_cast<int> (event.data1));
        object->setProperty ("value", static_cast<int> (event.data2));
    }

    return juce::var (object.release());
}

void PluginEditor::timerCallback()
{
#if JUCE_WEB_BROWSER
    if (webView == nullptr)
        return;

    juce::Array<juce::var> events;
    events.ensureStorageAllocated (maxEventsPerUiTick);

    PluginProcessor::MidiEvent event;
    while (events.size() < maxEventsPerUiTick && processorRef.popMidiEvent (event))
        events.add (midiEventToVar (event));

    if (events.isEmpty())
        return;

    auto batch = std::make_unique<juce::DynamicObject>();
    batch->setProperty ("events", events);
    batch->setProperty ("droppedTotal",
                        static_cast<juce::int64> (processorRef.getDroppedMidiEventCount()));
    webView->emitEventIfBrowserIsVisible ("midiEvents", juce::var (batch.release()));
#endif
}
