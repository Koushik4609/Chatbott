import { useEffect, useState, useRef } from "react";

export default function VoiceSystem({ text }) {
  const [voices, setVoices] = useState([]);
  const [selectedVoice, setSelectedVoice] = useState(null);
  const [tone, setTone] = useState("soft");
  const [isSpeaking, setIsSpeaking] = useState(false);

  const avatarRef = useRef();

  // Load voices
  useEffect(() => {
    const loadVoices = () => {
      const v = speechSynthesis.getVoices();
      setVoices(v);

      const female = v.find(voice =>
        voice.name.toLowerCase().includes("female") ||
        voice.name.toLowerCase().includes("samantha") ||
        voice.name.toLowerCase().includes("zira") ||
        voice.name.toLowerCase().includes("google")
      );

      setSelectedVoice(female || v[0]);
    };

    loadVoices();
    speechSynthesis.onvoiceschanged = loadVoices;
  }, []);

  // 🎤 SPEAK FUNCTION
  const speak = (inputText, emotion = "neutral") => {
    if (!inputText) return;

    speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(inputText);

    if (selectedVoice) utterance.voice = selectedVoice;

    // 🎭 Tone + Emotion settings
    let pitch = 1.2;
    let rate = 1;

    if (tone === "soft") {
      pitch = 1.4;
      rate = 1.0;
    } else if (tone === "flirty") {
      pitch = 1.6;
      rate = 1.1;
    } else if (tone === "anime") {
      pitch = 1.8;
      rate = 1.15;
    }

    // 🧠 Emotion tweaks
    if (emotion === "happy") {
      pitch += 0.2;
      rate += 0.1;
    } else if (emotion === "sad") {
      pitch -= 0.2;
      rate -= 0.1;
    } else if (emotion === "angry") {
      rate += 0.2;
    }

    utterance.pitch = pitch;
    utterance.rate = rate;

    // 🧍 Avatar Lip Sync
    utterance.onstart = () => {
      setIsSpeaking(true);
      startLipSync();
    };

    utterance.onend = () => {
      setIsSpeaking(false);
      stopLipSync();
    };

    speechSynthesis.speak(utterance);
  };

  // 🧍 Lip Sync Animation
  const startLipSync = () => {
    if (!avatarRef.current) return;

    avatarRef.current.style.animation = "talk 0.2s infinite";
  };

  const stopLipSync = () => {
    if (!avatarRef.current) return;

    avatarRef.current.style.animation = "none";
  };

  return (
    <div style={{ textAlign: "center" }}>
      {/* 🧍 Avatar */}
      <div
        ref={avatarRef}
        style={{
          width: "100px",
          height: "100px",
          borderRadius: "50%",
          background: "pink",
          margin: "20px auto"
        }}
      />

      {/* 🎀 Voice Selector */}
      <select onChange={(e) => setSelectedVoice(voices[e.target.value])}>
        {voices.map((v, i) => (
          <option key={i} value={i}>
            {v.name}
          </option>
        ))}
      </select>

      {/* 😏 Tone Selector */}
      <select onChange={(e) => setTone(e.target.value)}>
        <option value="soft">Soft 🎀</option>
        <option value="flirty">Flirty 😏</option>
        <option value="anime">Anime 🌸</option>
      </select>

      {/* 🎤 Buttons */}
      <div style={{ marginTop: "10px" }}>
        <button onClick={() => speak(text, "happy")}>Happy 😊</button>
        <button onClick={() => speak(text, "sad")}>Sad 😢</button>
        <button onClick={() => speak(text, "angry")}>Angry 😡</button>
      </div>

      {/* 💬 Manual Speak */}
      <button
        onClick={() => speak(text)}
        style={{ marginTop: "10px" }}
      >
        Speak 🔊
      </button>

      {/* 🧠 Styles for Lip Sync */}
      <style>
        {`
          @keyframes talk {
            0% { transform: scaleY(1); }
            50% { transform: scaleY(0.6); }
            100% { transform: scaleY(1); }
          }
        `}
      </style>
    </div>
  );
}
