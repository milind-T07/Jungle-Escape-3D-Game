using System;
using UnityEngine;
using JungleEscape.Core;

namespace JungleEscape.Gameplay
{
    /// <summary>
    /// Unity Physics CharacterController + Humanoid Animator driver for the realistic runner.
    /// Supports 3-lane transitions, jump, balanced double-jump, slide collider resizing, and stumble/fall.
    /// </summary>
    [RequireComponent(typeof(CharacterController))]
    public sealed class PlayerRunnerController : MonoBehaviour
    {
        [Header("Animator & Visuals")]
        [SerializeField] private Animator humanoidAnimator;
        [SerializeField] private GameObject shieldBubbleVisual;
        [SerializeField] private GameObject boostAuraVisual;
        [SerializeField] private ParticleSystem footstepDust;

        [Header("Movement Physics")]
        [SerializeField] private float laneSmoothSpeed = 15f;
        [SerializeField] private float jumpVelocity = 13.5f;
        [SerializeField] private float doubleJumpVelocity = 12.2f;
        [SerializeField] private float gravity = -34.5f;
        [SerializeField] private float slideDuration = 0.68f;

        private CharacterController _cc;
        private int _targetLane;
        private float _verticalVelocity;
        private int _jumpsUsed;
        private bool _isSliding;
        private float _slideTimer;
        private bool _isStumbling;
        private bool _isFallingGap;
        private bool _doubleJumpEnabled = true;

        private float _standHeight = 1.8f;
        private Vector3 _standCenter = new Vector3(0f, 0.9f, 0f);

        private static readonly int HashSpeed = Animator.StringToHash("RunSpeed");
        private static readonly int HashGrounded = Animator.StringToHash("IsGrounded");
        private static readonly int HashSliding = Animator.StringToHash("IsSliding");
        private static readonly int HashTurnTilt = Animator.StringToHash("TurnTilt");
        private static readonly int HashJumpTrigger = Animator.StringToHash("Jump");
        private static readonly int HashDoubleJumpTrigger = Animator.StringToHash("DoubleJump");
        private static readonly int HashStumbleTrigger = Animator.StringToHash("Stumble");

        public event Action OnFootstep;
        public event Action<bool> OnJump;
        public event Action OnSlide;
        public event Action OnNearMiss;
        public event Action<string> OnFatalObstacle;

        private float _footstepAccum;

        private void Awake()
        {
            _cc = GetComponent<CharacterController>();
            _standHeight = _cc.height;
            _standCenter = _cc.center;
        }

        public void SetDoubleJumpEnabled(bool enabled) => _doubleJumpEnabled = enabled;

        public void ResetRunner()
        {
            _targetLane = 0;
            _verticalVelocity = 0f;
            _jumpsUsed = 0;
            _isSliding = false;
            _slideTimer = 0f;
            _isStumbling = false;
            _isFallingGap = false;
            _footstepAccum = 0f;

            _cc.enabled = false;
            transform.position = Vector3.zero;
            transform.rotation = Quaternion.identity;
            _cc.height = _standHeight;
            _cc.center = _standCenter;
            _cc.enabled = true;

            if (humanoidAnimator != null)
            {
                humanoidAnimator.Rebind();
                humanoidAnimator.SetFloat(HashSpeed, 0f);
                humanoidAnimator.SetBool(HashGrounded, true);
                humanoidAnimator.SetBool(HashSliding, false);
            }
        }

        public void PerformAction(PlayerAction action)
        {
            if (_isStumbling || _isFallingGap) return;

            switch (action)
            {
                case PlayerAction.Left:
                    if (_targetLane > -1) _targetLane--;
                    break;
                case PlayerAction.Right:
                    if (_targetLane < 1) _targetLane++;
                    break;
                case PlayerAction.Jump:
                    if (_cc.isGrounded && _jumpsUsed == 0)
                    {
                        EndSlide();
                        _verticalVelocity = jumpVelocity;
                        _jumpsUsed = 1;
                        humanoidAnimator?.SetTrigger(HashJumpTrigger);
                        OnJump?.Invoke(false);
                    }
                    else if (_doubleJumpEnabled && !_cc.isGrounded && _jumpsUsed < 2)
                    {
                        _verticalVelocity = doubleJumpVelocity;
                        _jumpsUsed = 2;
                        humanoidAnimator?.SetTrigger(HashDoubleJumpTrigger);
                        OnJump?.Invoke(true);
                    }
                    break;
                case PlayerAction.Slide:
                    if (!_cc.isGrounded)
                    {
                        _verticalVelocity = Mathf.Min(_verticalVelocity, -20f);
                        _slideTimer = slideDuration * 0.75f;
                    }
                    else if (!_isSliding)
                    {
                        BeginSlide();
                    }
                    break;
            }
        }

        private void BeginSlide()
        {
            _isSliding = true;
            _slideTimer = slideDuration;
            _cc.height = _standHeight * 0.45f;
            _cc.center = new Vector3(0f, _cc.height * 0.5f, 0f);
            humanoidAnimator?.SetBool(HashSliding, true);
            OnSlide?.Invoke();
        }

        private void EndSlide()
        {
            _isSliding = false;
            _slideTimer = 0f;
            _cc.height = _standHeight;
            _cc.center = _standCenter;
            humanoidAnimator?.SetBool(HashSliding, false);
        }

        public void TriggerStumble()
        {
            _isStumbling = true;
            EndSlide();
            humanoidAnimator?.SetTrigger(HashStumbleTrigger);
        }

        public void RecoverFromSave()
        {
            _isStumbling = false;
            _isFallingGap = false;
            _verticalVelocity = 0f;
            _jumpsUsed = 0;
            EndSlide();
            _cc.enabled = false;
            transform.position = new Vector3(_targetLane * GameConstants.LaneWidth, 0.1f, transform.position.z);
            _cc.enabled = true;
        }

        public void TickRunner(float dt, float forwardSpeed, bool isPlaying, bool shieldActive, bool boostActive)
        {
            if (shieldBubbleVisual != null) shieldBubbleVisual.SetActive(shieldActive);
            if (boostAuraVisual != null) boostAuraVisual.SetActive(boostActive);

            if (!isPlaying || _isStumbling)
            {
                humanoidAnimator?.SetFloat(HashSpeed, 0f, 0.12f, dt);
                return;
            }

            float targetX = _targetLane * GameConstants.LaneWidth;
            float nextX = Mathf.Lerp(transform.position.x, targetX, Mathf.Min(1f, dt * laneSmoothSpeed));
            float dx = nextX - transform.position.x;
            float tilt = Mathf.Clamp(dx / Mathf.Max(0.001f, dt * 8f), -1.5f, 1.5f);

            if (_cc.isGrounded && _verticalVelocity < 0f)
            {
                _verticalVelocity = -2f;
                _jumpsUsed = 0;
                if (_slideTimer > 0f && !_isSliding) BeginSlide();
            }
            else
            {
                _verticalVelocity += gravity * dt;
            }

            if (_isSliding)
            {
                _slideTimer -= dt;
                if (_slideTimer <= 0f) EndSlide();
            }

            // Move forward along +Z in Unity world space
            Vector3 move = new Vector3(dx, _verticalVelocity * dt, forwardSpeed * dt);
            _cc.Move(move);

            if (transform.position.y < -1.8f && !_isFallingGap)
            {
                _isFallingGap = true;
                OnFatalObstacle?.Invoke("Fell into a Broken Bridge Chasm");
            }

            if (_cc.isGrounded && !_isSliding)
            {
                _footstepAccum += dt * (forwardSpeed * 0.31f);
                if (_footstepAccum >= 1f)
                {
                    _footstepAccum -= 1f;
                    if (footstepDust != null) footstepDust.Play();
                    OnFootstep?.Invoke();
                }
            }

            if (humanoidAnimator != null)
            {
                humanoidAnimator.SetFloat(HashSpeed, forwardSpeed, 0.08f, dt);
                humanoidAnimator.SetBool(HashGrounded, _cc.isGrounded);
                humanoidAnimator.SetFloat(HashTurnTilt, tilt, 0.08f, dt);
            }
        }

        private void OnTriggerEnter(Collider other)
        {
            if (other.CompareTag("Obstacle"))
            {
                OnFatalObstacle?.Invoke(other.name);
            }
            else if (other.CompareTag("NearMissZone"))
            {
                OnNearMiss?.Invoke();
            }
        }
    }
}
