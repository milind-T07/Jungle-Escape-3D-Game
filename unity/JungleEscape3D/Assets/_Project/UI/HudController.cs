using UnityEngine;
using UnityEngine.UIElements;
using JungleEscape.Core;
using JungleEscape.Gameplay;

namespace JungleEscape.UI
{
    public sealed class HudController : MonoBehaviour
    {
        [SerializeField] private UIDocument hudDocument;
        [SerializeField] private GameCoordinator coordinator;

        private Label _distLabel;
        private Label _coinsLabel;
        private Label _speedLabel;
        private VisualElement _root;

        private void OnEnable()
        {
            if (hudDocument == null) return;
            var root = hudDocument.rootVisualElement;
            _root = root.Q<VisualElement>("hud-root");
            _distLabel = root.Q<Label>("hud-distance");
            _coinsLabel = root.Q<Label>("hud-coins");
            _speedLabel = root.Q<Label>("hud-speed");

            var pauseBtn = root.Q<Button>("hud-pause-btn");
            if (pauseBtn != null)
            {
                pauseBtn.clicked += () => coordinator?.PauseRun();
            }
        }

        private void Update()
        {
            if (coordinator == null || _root == null) return;
            bool visible = coordinator.Phase == GamePhase.Playing || coordinator.Phase == GamePhase.Paused;
            _root.style.display = visible ? DisplayStyle.Flex : DisplayStyle.None;
            if (!visible) return;

            var snap = coordinator.Scores.GetSnapshot(BiomeType.AncientJungle);
            if (_distLabel != null) _distLabel.text = $"{snap.Distance} m";
            if (_coinsLabel != null) _coinsLabel.text = snap.Coins.ToString();
            if (_speedLabel != null) _speedLabel.text = $"{snap.SpeedMetersPerSec:F1} m/s";
        }
    }
}
