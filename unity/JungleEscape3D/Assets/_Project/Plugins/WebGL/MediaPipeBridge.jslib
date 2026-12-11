mergeInto(LibraryManager.library, {
  WebMP_StartCamera: function (enableHand, enableFace, enablePose) {
    if (window.JungleEscapeWebMP && window.JungleEscapeWebMP.start) {
      window.JungleEscapeWebMP.start(Boolean(enableHand), Boolean(enableFace), Boolean(enablePose));
    }
  },
  WebMP_StopCamera: function () {
    if (window.JungleEscapeWebMP && window.JungleEscapeWebMP.stop) {
      window.JungleEscapeWebMP.stop();
    }
  }
});
