using UnityEngine;
using JungleEscape.Core;

namespace JungleEscape.Gameplay
{
    public sealed class MonsterChaseController : MonoBehaviour
    {
        [SerializeField] private Animator beastAnimator;
        private bool _active;
        private float _timer;
        private float _offsetZ = 12f;

        public void StartChase(float duration = 9f)
        {
            _active = true;
            _timer = duration;
            _offsetZ = 12f;
            gameObject.SetActive(true);
        }

        public void StopChase()
        {
            _active = false;
            _timer = 0f;
            gameObject.SetActive(false);
        }

        public void TickChase(float dt, Transform playerTransform, float speed, bool isGameOver)
        {
            if (!_active) return;

            if (!isGameOver)
            {
                _timer -= dt;
                float desiredOffset = _timer > 1.8f ? 4.4f : 13.5f;
                _offsetZ = Mathf.Lerp(_offsetZ, desiredOffset, Mathf.Min(1f, dt * 2.4f));
                if (_timer <= 0f && _offsetZ > 11.5f)
                {
                    StopChase();
                    return;
                }
            }
            else
            {
                _offsetZ = Mathf.Lerp(_offsetZ, 1.75f, Mathf.Min(1f, dt * 6f));
            }

            Vector3 pos = transform.position;
            pos.x = Mathf.Lerp(pos.x, playerTransform.position.x, Mathf.Min(1f, dt * 6f));
            pos.z = playerTransform.position.z - _offsetZ;
            transform.position = pos;

            if (beastAnimator != null) beastAnimator.SetFloat("ChaseSpeed", speed);
        }
    }
}
