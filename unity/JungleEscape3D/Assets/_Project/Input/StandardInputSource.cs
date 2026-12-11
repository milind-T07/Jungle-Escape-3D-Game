using System;
using UnityEngine;
using UnityEngine.InputSystem;
using JungleEscape.Core;

namespace JungleEscape.Input
{
    public sealed class StandardInputSource : MonoBehaviour
    {
        [SerializeField] private float swipeThresholdPx = 42f;

        private Vector2 _pointerStart;
        private bool _dragging;

        public event Action<PlayerAction> OnAction;
        public event Action OnPausePressed;

        private void Update()
        {
            var kb = Keyboard.current;
            if (kb != null)
            {
                if (kb.escapeKey.wasPressedThisFrame) OnPausePressed?.Invoke();
                if (kb.leftArrowKey.wasPressedThisFrame || kb.aKey.wasPressedThisFrame) OnAction?.Invoke(PlayerAction.Left);
                if (kb.rightArrowKey.wasPressedThisFrame || kb.dKey.wasPressedThisFrame) OnAction?.Invoke(PlayerAction.Right);
                if (kb.upArrowKey.wasPressedThisFrame || kb.wKey.wasPressedThisFrame || kb.spaceKey.wasPressedThisFrame)
                    OnAction?.Invoke(PlayerAction.Jump);
                if (kb.downArrowKey.wasPressedThisFrame || kb.sKey.wasPressedThisFrame) OnAction?.Invoke(PlayerAction.Slide);
            }

            // Mouse click-drag & Touchscreen swipe support
            var pointer = Pointer.current;
            if (pointer != null)
            {
                if (pointer.press.wasPressedThisFrame)
                {
                    _dragging = true;
                    _pointerStart = pointer.position.ReadValue();
                }
                else if (_dragging && pointer.press.isPressed)
                {
                    Vector2 delta = pointer.position.ReadValue() - _pointerStart;
                    if (delta.magnitude >= swipeThresholdPx)
                    {
                        _dragging = false;
                        if (Mathf.Abs(delta.x) >= Mathf.Abs(delta.y))
                            OnAction?.Invoke(delta.x < 0 ? PlayerAction.Left : PlayerAction.Right);
                        else
                            OnAction?.Invoke(delta.y > 0 ? PlayerAction.Jump : PlayerAction.Slide);
                    }
                }
                else if (pointer.press.wasReleasedThisFrame)
                {
                    _dragging = false;
                }
            }
        }
    }
}
