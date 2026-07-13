#include <PluginProcessor.h>
#include <catch2/catch_test_macros.hpp>
#include <catch2/matchers/catch_matchers_string.hpp>

TEST_CASE ("Plugin identity and MIDI capabilities", "[plugin]")
{
    PluginProcessor plugin;

    CHECK_THAT (plugin.getName().toStdString(), Catch::Matchers::Equals ("midi world"));
    CHECK (plugin.acceptsMidi());
    CHECK_FALSE (plugin.producesMidi());
    CHECK (plugin.isMidiEffect());
    CHECK (plugin.getTotalNumInputChannels() == 0);
    CHECK (plugin.getTotalNumOutputChannels() == 0);
}

TEST_CASE ("Incoming MIDI is captured for the UI and never passed through", "[midi]")
{
    PluginProcessor plugin;
    plugin.prepareToPlay (48000.0, 128);

    juce::AudioBuffer<float> buffer (1, 128);
    juce::MidiBuffer midi;
    midi.addEvent (juce::MidiMessage::noteOn (2, 64, static_cast<juce::uint8> (100)), 12);
    midi.addEvent (juce::MidiMessage::controllerEvent (2, 74, 96), 24);
    midi.addEvent (juce::MidiMessage::noteOff (2, 64, static_cast<juce::uint8> (45)), 36);
    midi.addEvent (juce::MidiMessage::allSoundOff (2), 48);

    plugin.processBlock (buffer, midi);
    CHECK (midi.isEmpty());

    PluginProcessor::MidiEvent event;
    REQUIRE (plugin.popMidiEvent (event));
    CHECK (event.type == PluginProcessor::MidiEventType::noteOn);
    CHECK (event.channel == 2);
    CHECK (event.data1 == 64);
    CHECK (event.data2 == 100);
    CHECK (event.sampleOffset == 12);

    REQUIRE (plugin.popMidiEvent (event));
    CHECK (event.type == PluginProcessor::MidiEventType::controller);
    CHECK (event.data1 == 74);
    CHECK (event.data2 == 96);

    REQUIRE (plugin.popMidiEvent (event));
    CHECK (event.type == PluginProcessor::MidiEventType::noteOff);
    CHECK (event.data1 == 64);
    CHECK (event.data2 == 45);

    REQUIRE (plugin.popMidiEvent (event));
    CHECK (event.type == PluginProcessor::MidiEventType::allNotesOff);
    CHECK_FALSE (plugin.popMidiEvent (event));
}
