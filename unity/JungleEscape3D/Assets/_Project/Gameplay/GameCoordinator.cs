using UnityEngine;
using Unity.Cinemachine;
using JungleEscape.Core;
using JungleEscape.Input;
using JungleEscape.Vision;
using JungleEscape.Audio;

namespace JungleEscape.Gameplay
{
    public sealed class GameCoordinator : MonoBehaviour
    {
        [Header("Scene References")]
        [SerializeField] private PlayerRunnerController playerRunner;
        [SerializeField] private MonsterChaseController monsterChaser;
        [SerializeField] private WorldChunkPool worldPool;
        [SerializeField] private CinemachineCamera previewCamera;
        [SerializeField] private CinemachineCamera runnerCamera;
        [SerializeField] private CinemachineCamera gameOverCamera;
        [SerializeField] private AudioService audioService;

        public SaveSystem Save { get; private set; }
        public ScoreManager Scores { get; private set; }
        public AchievementService Achievements { get; private set; }
        public PowerUpService PowerUps { get; private set; }
        public LevelGenerator LevelGen { get; private set; }

        public GamePhase Phase { get; private set; } = GamePhase.Menu;

        private float _dyingTimer;
        private string _pendingFailureReason = "";
        private SpecialEventType _activeEvent = SpecialEventType.None;
        private float _eventTimer;
        private float _nextEventCountdown = 14f;

        private void Awake()
        {
            Save = new SaveSystem();
            Scores = new ScoreManager();
            Achievements = new AchievementService(Save);
            PowerUps = new PowerUpService();
            PowerUps.SetLevels(Save.Data.powerUpLevels);
            LevelGen = new LevelGenerator();

            playerRunner.OnFatalObstacle += HandleFatalCollision;
            playerRunner.OnNearMiss += () =>
            {
                Scores.AddNearMissBonus(PowerUps.IsActive(PowerUpType.Multiplier));
                audioService?.PlayNearMiss();
            };
            playerRunner.OnJump += isDouble => audioService?.PlayJump(isDouble);
            playerRunner.OnSlide += () => audioService?.PlaySlide();
            playerRunner.OnFootstep += () => audioService?.PlayFootstep();
        }

        private void Start()
        {
            EnterMainMenu();
        }

        public void EnterMainMenu()
        {
            Phase = GamePhase.Menu;
            worldPool.ResetWorld();
            playerRunner.ResetRunner();
            monsterChaser.StopChase();
            SetCameraMode(preview: true, gameOver: false);
            audioService?.StopMusic();
        }

        public void StartRun()
        {
            Phase = GamePhase.Playing;
            Scores.Reset(Save.Data.settings.selectedGameMode);
            PowerUps.Reset();
            LevelGen.Reset();
            worldPool.ResetWorld();
            playerRunner.SetDoubleJumpEnabled(Save.Data.settings.doubleJumpEnabled);
            playerRunner.ResetRunner();
            SetCameraMode(preview: false, gameOver: false);

            _activeEvent = SpecialEventType.MonsterChase;
            _eventTimer = 7.5f;
            monsterChaser.StartChase(_eventTimer);
            audioService?.StartMusic();
            audioService?.PlayMonsterGrowl();
        }

        public void PauseRun()
        {
            if (Phase != GamePhase.Playing) return;
            Phase = GamePhase.Paused;
            Time.timeScale = 0f;
        }

        public void ResumeRun()
        {
            if (Phase != GamePhase.Paused) return;
            Time.timeScale = 1f;
            Phase = GamePhase.Playing;
        }

        public void DispatchRunnerAction(PlayerAction action)
        {
            if (Phase == GamePhase.Playing && _dyingTimer <= 0f)
                playerRunner.PerformAction(action);
        }

        private void HandleFatalCollision(string reason)
        {
            if (Phase != GamePhase.Playing || _dyingTimer > 0f) return;

            if (PowerUps.IsActive(PowerUpType.Boost)) return;
            var protectedBy = PowerUps.ConsumeProtection();
            if (protectedBy.HasValue)
            {
                playerRunner.RecoverFromSave();
                audioService?.PlayShieldBreak();
                return;
            }

            _dyingTimer = 0.75f;
            _pendingFailureReason = reason;
            playerRunner.TriggerStumble();
            monsterChaser.StartChase(3f);
            audioService?.PlayCollision();
            audioService?.PlayMonsterGrowl();
            SetCameraMode(preview: false, gameOver: true);
        }

        private void Update()
        {
            if (Phase != GamePhase.Playing) return;
            float dt = Time.deltaTime;

            if (_dyingTimer > 0f)
            {
                _dyingTimer -= dt;
                playerRunner.TickRunner(dt, 0f, false, false, false);
                monsterChaser.TickChase(dt, playerRunner.transform, 18f, true);
                if (_dyingTimer <= 0f) FinalizeGameOver();
                return;
            }

            bool boost = PowerUps.IsActive(PowerUpType.Boost);
            bool shield = PowerUps.IsActive(PowerUpType.Shield) || PowerUps.IsActive(PowerUpType.HealthProtection);
            bool mult = PowerUps.IsActive(PowerUpType.Multiplier);

            PowerUps.Tick(dt);
            var diff = Scores.UpdateRun(dt, boost, mult);

            playerRunner.TickRunner(dt, diff.CurrentSpeed, true, shield, boost);
            monsterChaser.TickChase(dt, playerRunner.transform, diff.CurrentSpeed, false);
            worldPool.UpdateWorld(playerRunner.transform.position.z);

            if (_activeEvent != SpecialEventType.None)
            {
                _eventTimer -= dt;
                if (_eventTimer <= 0f)
                {
                    _activeEvent = SpecialEventType.None;
                    _nextEventCountdown = Random.Range(16f, 26f);
                }
            }
            else
            {
                _nextEventCountdown -= dt;
                if (_nextEventCountdown <= 0f)
                {
                    _activeEvent = (SpecialEventType)Random.Range(1, 6);
                    _eventTimer = 9.5f;
                    if (_activeEvent == SpecialEventType.MonsterChase)
                    {
                        monsterChaser.StartChase(_eventTimer);
                        audioService?.PlayMonsterGrowl();
                    }
                }
            }

            Achievements.EvaluateRun((int)Scores.Distance, 0, 0, diff.CurrentSpeed);
        }

        private void FinalizeGameOver()
        {
            Phase = GamePhase.GameOver;
            audioService?.StopMusic();
            audioService?.PlayGameOver();
            var snap = Scores.GetSnapshot(worldPool.ActiveBiome, _pendingFailureReason);
            Save.RecordRun(snap, Scores.PeakSpeed);
        }

        private void SetCameraMode(bool preview, bool gameOver)
        {
            if (previewCamera != null) previewCamera.Priority = preview ? 20 : 5;
            if (runnerCamera != null) runnerCamera.Priority = !preview && !gameOver ? 20 : 5;
            if (gameOverCamera != null) gameOverCamera.Priority = gameOver ? 25 : 5;
        }
    }
}
