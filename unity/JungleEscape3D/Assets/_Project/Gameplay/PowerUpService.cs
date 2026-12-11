using System.Collections.Generic;
using UnityEngine;
using JungleEscape.Core;

namespace JungleEscape.Gameplay
{
    public sealed class PowerUpService
    {
        private readonly Dictionary<PowerUpType, float> _remaining = new();
        private readonly Dictionary<PowerUpType, float> _durations = new();
        private PowerUpLevelsData _levels = new();

        public void SetLevels(PowerUpLevelsData levels) => _levels = levels ?? new PowerUpLevelsData();

        public void Activate(PowerUpType type)
        {
            float baseDur = type switch
            {
                PowerUpType.Magnet => 9.0f,
                PowerUpType.Shield => 12.0f,
                PowerUpType.Boost => 4.5f,
                PowerUpType.Multiplier => 10.5f,
                PowerUpType.HealthProtection => 999f,
                _ => 8f
            };
            int lvl = _levels.GetLevel(type);
            float total = type == PowerUpType.HealthProtection ? 999f : baseDur + (lvl - 1) * 1.8f;
            _remaining[type] = total;
            _durations[type] = total;
        }

        public bool IsActive(PowerUpType type) => _remaining.ContainsKey(type);

        public PowerUpType? ConsumeProtection()
        {
            if (_remaining.Remove(PowerUpType.Shield)) return PowerUpType.Shield;
            if (_remaining.Remove(PowerUpType.HealthProtection)) return PowerUpType.HealthProtection;
            return null;
        }

        public void Tick(float dt)
        {
            var expired = new List<PowerUpType>();
            var keys = new List<PowerUpType>(_remaining.Keys);
            foreach (var k in keys)
            {
                if (k == PowerUpType.HealthProtection) continue;
                _remaining[k] -= dt;
                if (_remaining[k] <= 0f) expired.Add(k);
            }
            foreach (var k in expired) _remaining.Remove(k);
        }

        public IReadOnlyDictionary<PowerUpType, float> ActiveRemaining => _remaining;
        public float GetDuration(PowerUpType type) => _durations.TryGetValue(type, out float d) ? d : 1f;

        public void Reset()
        {
            _remaining.Clear();
            _durations.Clear();
        }
    }
}
