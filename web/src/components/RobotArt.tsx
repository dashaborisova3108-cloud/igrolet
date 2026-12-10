export function RobotArt() {
  return (
    <div className="space-art" aria-hidden="true">
      <i className="orbit orbit-one" />
      <i className="orbit orbit-two" />
      <b className="star star-one">✦</b>
      <b className="star star-two">✦</b>
      <b className="star star-three">✧</b>
      <div className="bot">
        <i className="antenna" />
        <i className="ear ear-left" />
        <i className="ear ear-right" />
        <div className="bot-head">
          <div className="visor">
            <i className="eye" />
            <i className="eye" />
            <i className="smile" />
          </div>
        </div>
        <div className="bot-body">
          <i className="body-mark">✦</i>
        </div>
        <i className="arm arm-left" />
        <i className="arm arm-right" />
        <i className="foot foot-left" />
        <i className="foot foot-right" />
      </div>
    </div>
  );
}

export function ForestThumb() {
  return (
    <div className="forest-art" aria-hidden="true">
      <i className="moon" />
      <i className="hill hill-back" />
      <i className="hill hill-front" />
      <i className="pines" />
      <i className="firefly" />
    </div>
  );
}
