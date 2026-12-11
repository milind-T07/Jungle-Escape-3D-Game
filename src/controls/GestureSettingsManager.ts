import { HeadSensitivityPreset, PlayerAction } from '../game/GameState';

export type GameSemanticCommand =
  | PlayerAction
  | 'pause'
  | 'confirm'
  | 'powerup'
  | 'shield'
  | 'select'
  | 'toggle-gesture'
  | 'bonus'
  | 'special'
  | 'boost';

export interface GestureMappingsConfig {
  handPoseMap: Record<string, GameSemanticCommand | 'none'>;
  faceExprMap: Record<string, GameSemanticCommand | 'none'>;
  bodyPoseMap: Record<string, GameSemanticCommand | 'none'>;
}

export class GestureSettingsManager {
  fingerThreshold = 0.25;
  fingerCooldownMs = 450;
  fingerMinHoldFrames = 2;

  handPoseMinConfidence = 0.62;
  handPoseCooldownMs = 680;

  // Preserved working Head Tracking defaults
  headPreset: HeadSensitivityPreset = 'medium';
  headThresholdDeg = 13;
  headCooldownMs = 480;

  bodyThreshold = 0.16;
  bodyCooldownMs = 550;
  inferenceRateHz = 30;
  allowOptionalFaceExtras = true;
  allowOptionalBodyMappings = true;

  mappings: GestureMappingsConfig = {
    handPoseMap: {
      Open_Palm: 'pause',
      Closed_Fist: 'confirm',
      Thumb_Up: 'powerup',
      Thumb_Down: 'slide',
      Victory: 'shield',
      Pointing_Up: 'special',
      pinch: 'select',
      two_open_palms: 'toggle-gesture',
    },
    faceExprMap: {
      smile: 'bonus',
      eyebrow_raise: 'special',
      double_blink: 'pause',
      double_nod: 'boost',
    },
    bodyPoseMap: {
      lean_left: 'left',
      lean_right: 'right',
      raise_left_arm: 'powerup',
      raise_right_arm: 'shield',
      raise_both_arms: 'jump',
      lean_forward: 'boost',
      lean_backward: 'slide',
    },
  };
}
