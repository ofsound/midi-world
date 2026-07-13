#include "PluginProcessor.h"
#include "PluginEditor.h"

PluginProcessor::PluginProcessor()
    : AudioProcessor (BusesProperties())
{
}

void PluginProcessor::prepareToPlay (double sampleRate, int samplesPerBlock)
{
    juce::ignoreUnused (sampleRate, samplesPerBlock);
    processedSampleCount = 0;
    discardPendingMidiEvents();
}

void PluginProcessor::releaseResources()
{
}

bool PluginProcessor::isBusesLayoutSupported (const BusesLayout& layouts) const
{
    return layouts.inputBuses.isEmpty() && layouts.outputBuses.isEmpty();
}

void PluginProcessor::processBlock (juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midiMessages)
{
    juce::ignoreUnused (buffer);

    for (const auto metadata : midiMessages)
        pushMidiEvent (metadata.getMessage(), metadata.samplePosition);

    processedSampleCount += static_cast<std::uint64_t> (juce::jmax (0, buffer.getNumSamples()));

    // This is a visualizer, not a MIDI thru device. Never emit the incoming stream.
    midiMessages.clear();
}

void PluginProcessor::pushMidiEvent (const juce::MidiMessage& message, const int sampleOffset) noexcept
{
    MidiEvent event;

    if (message.isNoteOn())
    {
        event.type = MidiEventType::noteOn;
        event.data1 = static_cast<std::uint8_t> (message.getNoteNumber());
        event.data2 = static_cast<std::uint8_t> (message.getVelocity());
    }
    else if (message.isNoteOff())
    {
        event.type = MidiEventType::noteOff;
        event.data1 = static_cast<std::uint8_t> (message.getNoteNumber());
        event.data2 = static_cast<std::uint8_t> (message.getVelocity());
    }
    else if (message.isController())
    {
        event.type = (message.isAllNotesOff() || message.isAllSoundOff())
                         ? MidiEventType::allNotesOff
                         : MidiEventType::controller;
        event.data1 = static_cast<std::uint8_t> (message.getControllerNumber());
        event.data2 = static_cast<std::uint8_t> (message.getControllerValue());
    }
    else
    {
        return;
    }

    event.channel = static_cast<std::uint8_t> (message.getChannel());
    event.sampleOffset = sampleOffset;
    event.samplePosition = processedSampleCount
                           + static_cast<std::uint64_t> (juce::jmax (0, sampleOffset));

    const auto write = queueWriteIndex.load (std::memory_order_relaxed);
    const auto nextWrite = (write + 1) % midiQueueCapacity;

    if (nextWrite == queueReadIndex.load (std::memory_order_acquire))
    {
        droppedMidiEvents.fetch_add (1, std::memory_order_relaxed);
        return;
    }

    midiQueue[write] = event;
    queueWriteIndex.store (nextWrite, std::memory_order_release);
}

bool PluginProcessor::popMidiEvent (MidiEvent& event) noexcept
{
    const auto read = queueReadIndex.load (std::memory_order_relaxed);

    if (read == queueWriteIndex.load (std::memory_order_acquire))
        return false;

    event = midiQueue[read];
    queueReadIndex.store ((read + 1) % midiQueueCapacity, std::memory_order_release);
    return true;
}

void PluginProcessor::discardPendingMidiEvents() noexcept
{
    queueReadIndex.store (queueWriteIndex.load (std::memory_order_acquire),
                          std::memory_order_release);
    droppedMidiEvents.store (0, std::memory_order_relaxed);
}

std::uint64_t PluginProcessor::getDroppedMidiEventCount() const noexcept
{
    return droppedMidiEvents.load (std::memory_order_relaxed);
}

juce::AudioProcessorEditor* PluginProcessor::createEditor()
{
    return new PluginEditor (*this);
}

bool PluginProcessor::hasEditor() const
{
    return true;
}

const juce::String PluginProcessor::getName() const
{
    return JucePlugin_Name;
}

bool PluginProcessor::acceptsMidi() const
{
    return true;
}

bool PluginProcessor::producesMidi() const
{
    return false;
}

bool PluginProcessor::isMidiEffect() const
{
    return true;
}

double PluginProcessor::getTailLengthSeconds() const
{
    return 0.0;
}

int PluginProcessor::getNumPrograms()
{
    return 1;
}

int PluginProcessor::getCurrentProgram()
{
    return 0;
}

void PluginProcessor::setCurrentProgram (int index)
{
    juce::ignoreUnused (index);
}

const juce::String PluginProcessor::getProgramName (int index)
{
    juce::ignoreUnused (index);
    return {};
}

void PluginProcessor::changeProgramName (int index, const juce::String& newName)
{
    juce::ignoreUnused (index, newName);
}

void PluginProcessor::getStateInformation (juce::MemoryBlock& destData)
{
    juce::ignoreUnused (destData);
}

void PluginProcessor::setStateInformation (const void* data, int sizeInBytes)
{
    juce::ignoreUnused (data, sizeInBytes);
}

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter()
{
    return new PluginProcessor();
}
