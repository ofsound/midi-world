#pragma once

#include <array>
#include <atomic>
#include <cstdint>

#include <juce_audio_processors/juce_audio_processors.h>

class PluginProcessor final : public juce::AudioProcessor
{
public:
    enum class MidiEventType : std::uint8_t
    {
        noteOn,
        noteOff,
        controller,
        allNotesOff
    };

    struct MidiEvent
    {
        MidiEventType type = MidiEventType::noteOn;
        std::uint8_t channel = 1;
        std::uint8_t data1 = 0;
        std::uint8_t data2 = 0;
        std::int32_t sampleOffset = 0;
        std::uint64_t samplePosition = 0;
    };

    PluginProcessor();
    ~PluginProcessor() override = default;

    void prepareToPlay (double sampleRate, int samplesPerBlock) override;
    void releaseResources() override;
    bool isBusesLayoutSupported (const BusesLayout& layouts) const override;
    void processBlock (juce::AudioBuffer<float>&, juce::MidiBuffer&) override;

    juce::AudioProcessorEditor* createEditor() override;
    bool hasEditor() const override;

    const juce::String getName() const override;
    bool acceptsMidi() const override;
    bool producesMidi() const override;
    bool isMidiEffect() const override;
    double getTailLengthSeconds() const override;

    int getNumPrograms() override;
    int getCurrentProgram() override;
    void setCurrentProgram (int index) override;
    const juce::String getProgramName (int index) override;
    void changeProgramName (int index, const juce::String& newName) override;

    void getStateInformation (juce::MemoryBlock& destData) override;
    void setStateInformation (const void* data, int sizeInBytes) override;

    bool popMidiEvent (MidiEvent& event) noexcept;
    void discardPendingMidiEvents() noexcept;
    std::uint64_t getDroppedMidiEventCount() const noexcept;

private:
    static constexpr std::size_t midiQueueCapacity = 2048;

    void pushMidiEvent (const juce::MidiMessage& message, int sampleOffset) noexcept;

    std::array<MidiEvent, midiQueueCapacity> midiQueue {};
    std::atomic<std::size_t> queueWriteIndex { 0 };
    std::atomic<std::size_t> queueReadIndex { 0 };
    std::atomic<std::uint64_t> droppedMidiEvents { 0 };
    std::uint64_t processedSampleCount = 0;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (PluginProcessor)
};
