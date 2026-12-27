const SHAPE = {
  display: 'inline-block',
  width: 44,
  height: 22,
  borderRadius: 11,
  background: 'rgba(0, 0, 0, 0.06)',
};

export function UnknownSwitch() {
  return <span aria-hidden style={SHAPE} />;
}
