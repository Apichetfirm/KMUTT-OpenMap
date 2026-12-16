export function desktopMapPadding({tablet,cardOpen,panelWidth=0}) {
  const rightOverlay=cardOpen?380:panelWidth;
  return {
    left:(tablet?340:368)+32,
    right:76+(!tablet&&rightOverlay?rightOverlay+16:0),
    top:0,
    bottom:0
  };
}
