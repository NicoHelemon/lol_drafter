type Side = 'blue' | 'red';

export default function SideSelector({
  side,
  disabled,
  onChange,
}: {
  side: Side;
  disabled: boolean;
  onChange: (side: Side) => void;
}) {
  const choose = (value: Side) => {
    if (!disabled && value !== side) onChange(value);
  };
  return (
    <section className="side-choice" aria-label="Ally team side">
      <div
        className="side-map"
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          choose(e.clientY - box.top > e.clientX - box.left ? 'blue' : 'red');
        }}
      >
        <svg viewBox="0 0 320 320" aria-hidden="true">
          <path className={`map-blue ${side === 'blue' ? 'selected' : ''}`} d="M0 0V320H320Z" />
          <path className={`map-red ${side === 'red' ? 'selected' : ''}`} d="M0 0H320V320Z" />
          <path
            className="map-lanes"
            d="M24 25V268Q24 296 52 296H295M25 294L293 26M25 24H268Q296 24 296 52V295"
          />
          <g fill="#d6d0b3" opacity=".65">
            {[65, 150, 235].map((n) => (
              <g key={n}>
                <circle cx="24" cy={n} r="6" />
                <circle cx={n} cy="296" r="6" />
                <circle cx="296" cy={320 - n} r="6" />
                <circle cx={320 - n} cy="24" r="6" />
              </g>
            ))}
          </g>
          <path className="map-river" d="M0 0L320 320" />
          <path className="map-bases" d="M0 220L100 320M220 0L320 100" />
          {[
            ['blue', 29, 291],
            ['red', 291, 29],
          ].map(([color, x, y]) => (
            <circle
              key={color}
              cx={x}
              cy={y}
              r={color === side ? 17 : 11}
              fill={color === side ? '#ffe29c' : color === 'blue' ? '#82c5ff' : '#ff929a'}
            />
          ))}
        </svg>
        {(['blue', 'red'] as const).map((color) => (
          <button
            key={color}
            type="button"
            className={'side-region ' + color}
            aria-label={color === 'blue' ? 'Blue side' : 'Red side'}
            aria-pressed={color === side}
            disabled={disabled}
            onClick={(e) => {
              e.stopPropagation();
              choose(color);
            }}
          >
            {color === side && <span>You</span>}
          </button>
        ))}
      </div>
    </section>
  );
}
