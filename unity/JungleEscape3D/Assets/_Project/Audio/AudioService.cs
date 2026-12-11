using UnityEngine;
using UnityEngine.Audio;

namespace JungleEscape.Audio
{
    public sealed class AudioService : MonoBehaviour
    {
        [SerializeField] private AudioMixer mixer;
        [SerializeField] private AudioSource musicSource;
        [SerializeField] private AudioSource ambienceSource;
        [SerializeField] private AudioSource sfxSource;

        [Header("Clips")]
        [SerializeField] private AudioClip footstepClip;
        [SerializeField] private AudioClip jumpClip;
        [SerializeField] private AudioClip doubleJumpClip;
        [SerializeField] private AudioClip slideClip;
        [SerializeField] private AudioClip coinClip;
        [SerializeField] private AudioClip collisionClip;
        [SerializeField] private AudioClip monsterGrowlClip;
        [SerializeField] private AudioClip nearMissClip;
        [SerializeField] private AudioClip shieldBreakClip;
        [SerializeField] private AudioClip gameOverClip;

        public void SetVolumes(float musicVol, float sfxVol, bool muted)
        {
            if (mixer == null) return;
            mixer.SetFloat("MusicVol", muted ? -80f : Mathf.Log10(Mathf.Max(0.0001f, musicVol)) * 20f);
            mixer.SetFloat("SfxVol", muted ? -80f : Mathf.Log10(Mathf.Max(0.0001f, sfxVol)) * 20f);
        }

        public void StartMusic()
        {
            if (musicSource != null && !musicSource.isPlaying) musicSource.Play();
            if (ambienceSource != null && !ambienceSource.isPlaying) ambienceSource.Play();
        }

        public void StopMusic()
        {
            musicSource?.Stop();
        }

        public void PlayFootstep() => PlaySfx(footstepClip, 0.55f);
        public void PlayJump(bool isDouble) => PlaySfx(isDouble && doubleJumpClip != null ? doubleJumpClip : jumpClip, 0.8f);
        public void PlaySlide() => PlaySfx(slideClip, 0.75f);
        public void PlayCoin() => PlaySfx(coinClip, 0.85f);
        public void PlayCollision() => PlaySfx(collisionClip, 1.0f);
        public void PlayMonsterGrowl() => PlaySfx(monsterGrowlClip, 0.9f);
        public void PlayNearMiss() => PlaySfx(nearMissClip, 0.65f);
        public void PlayShieldBreak() => PlaySfx(shieldBreakClip, 0.9f);
        public void PlayGameOver() => PlaySfx(gameOverClip, 0.95f);

        private void PlaySfx(AudioClip clip, float volume)
        {
            if (sfxSource != null && clip != null) sfxSource.PlayOneShot(clip, volume);
        }
    }
}
