"""
Model manager for Qwen3-TTS using MLX (Apple Silicon native acceleration).

Handles loading/unloading of CustomVoice and VoiceDesign models,
memory tracking via MLX Metal API, and speaker/language lists.
"""

import gc
import asyncio
import psutil


class ModelManager:
    def __init__(self):
        self.custom_voice_model = None
        self.voice_design_model = None

        # State tracking: "unloaded" | "loading" | "loaded" | "unloading"
        self.custom_voice_state: str = "unloaded"
        self.voice_design_state: str = "unloaded"

        # Lock to prevent concurrent load/unload operations
        self._state_lock = asyncio.Lock()

        print("[ModelManager] Backend: MLX (Apple Silicon)")

    def load_custom_voice(self, model_path: str):
        """Load the CustomVoice model (MLX quantized)."""
        self.custom_voice_state = "loading"
        try:
            from mlx_audio.tts.utils import load_model

            print(f"[ModelManager] Loading CustomVoice model from: {model_path}")
            self.custom_voice_model = load_model(model_path)
            self.custom_voice_state = "loaded"
            print("[ModelManager] CustomVoice model loaded successfully.")
            return self.custom_voice_model
        except Exception:
            self.custom_voice_model = None
            self.custom_voice_state = "unloaded"
            gc.collect()
            try:
                import mlx.core as mx
                mx.metal.clear_cache()
            except Exception:
                pass
            raise

    def load_voice_design(self, model_path: str):
        """Load the VoiceDesign model (MLX quantized)."""
        self.voice_design_state = "loading"
        try:
            from mlx_audio.tts.utils import load_model

            print(f"[ModelManager] Loading VoiceDesign model from: {model_path}")
            self.voice_design_model = load_model(model_path)
            self.voice_design_state = "loaded"
            print("[ModelManager] VoiceDesign model loaded successfully.")
            return self.voice_design_model
        except Exception:
            self.voice_design_model = None
            self.voice_design_state = "unloaded"
            gc.collect()
            try:
                import mlx.core as mx
                mx.metal.clear_cache()
            except Exception:
                pass
            raise

    def unload_custom_voice(self):
        """Unload the CustomVoice model and free memory."""
        self.custom_voice_state = "unloading"
        print("[ModelManager] Unloading CustomVoice model...")
        self.custom_voice_model = None
        gc.collect()
        try:
            import mlx.core as mx
            mx.metal.clear_cache()
        except Exception:
            pass
        self.custom_voice_state = "unloaded"
        print("[ModelManager] CustomVoice model unloaded.")

    def unload_voice_design(self):
        """Unload the VoiceDesign model and free memory."""
        self.voice_design_state = "unloading"
        print("[ModelManager] Unloading VoiceDesign model...")
        self.voice_design_model = None
        gc.collect()
        try:
            import mlx.core as mx
            mx.metal.clear_cache()
        except Exception:
            pass
        self.voice_design_state = "unloaded"
        print("[ModelManager] VoiceDesign model unloaded.")

    def get_speakers(self) -> list:
        """Get the list of supported speakers from CustomVoice model."""
        # Try model's own speaker list first, fallback to known list
        if self.custom_voice_model:
            try:
                speakers = self.custom_voice_model.supported_speakers
                if speakers:
                    return speakers
            except (AttributeError, Exception):
                pass
        return [
            "Vivian", "Serena", "Uncle_Fu", "Dylan",
            "Eric", "Ryan", "Aiden", "Ono_Anna", "Sohee"
        ]

    def get_languages(self) -> list:
        """Get the list of supported languages."""
        return [
            "Auto", "Chinese", "English", "Japanese", "Korean",
            "German", "French", "Russian", "Portuguese", "Spanish", "Italian"
        ]

    def get_memory_info(self) -> dict:
        """Get current memory usage statistics."""
        process = psutil.Process()
        mem_info = process.memory_info()

        result = {
            "process_rss_mb": round(mem_info.rss / (1024 * 1024), 1),
            "process_vms_mb": round(mem_info.vms / (1024 * 1024), 1),
            "custom_voice_state": self.custom_voice_state,
            "voice_design_state": self.voice_design_state,
            "mlx_active_mb": None,
            "mlx_peak_mb": None,
        }

        try:
            import mlx.core as mx
            result["mlx_active_mb"] = round(
                mx.metal.get_active_memory() / (1024 * 1024), 1
            )
        except (ImportError, AttributeError, RuntimeError):
            pass
        try:
            import mlx.core as mx
            result["mlx_peak_mb"] = round(
                mx.metal.get_peak_memory() / (1024 * 1024), 1
            )
        except (ImportError, AttributeError, RuntimeError):
            pass

        return result

    @staticmethod
    def get_top_processes(limit: int = 15) -> list:
        """Get the top memory-consuming processes on the system."""
        procs = []
        for proc in psutil.process_iter(['pid', 'name', 'memory_info']):
            try:
                rss = proc.info['memory_info'].rss
                procs.append({
                    "pid": proc.info['pid'],
                    "name": proc.info['name'],
                    "rss_mb": round(rss / (1024 * 1024), 1),
                })
            except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
                continue
        procs.sort(key=lambda x: x["rss_mb"], reverse=True)
        return procs[:limit]


# Global singleton
model_manager = ModelManager()
