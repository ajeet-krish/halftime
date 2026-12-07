import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const baseProps: IconProps = {
    width: 16,
    height: 16,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
};

export function SearchIcon(props: IconProps) {
    return (
        <svg {...baseProps} {...props}>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
        </svg>
    );
}

export function CloseIcon(props: IconProps) {
    return (
        <svg {...baseProps} {...props}>
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
        </svg>
    );
}

export function RefreshIcon(props: IconProps) {
    return (
        <svg {...baseProps} {...props}>
            <path d="M21 12a9 9 0 1 1-2.64-6.36" />
            <path d="M21 3v6h-6" />
        </svg>
    );
}

export function WalletIcon(props: IconProps) {
    return (
        <svg {...baseProps} {...props}>
            <path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
            <path d="M16 12h5v4h-5a2 2 0 0 1 0-4Z" />
        </svg>
    );
}

export function CopyIcon(props: IconProps) {
    return (
        <svg {...baseProps} {...props}>
            <rect width="12" height="12" x="9" y="9" rx="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </svg>
    );
}

export function CheckIcon(props: IconProps) {
    return (
        <svg {...baseProps} {...props}>
            <path d="M20 6 9 17l-5-5" />
        </svg>
    );
}

export function FilterIcon(props: IconProps) {
    return (
        <svg {...baseProps} {...props}>
            <path d="M3 6h18" />
            <path d="M7 12h10" />
            <path d="M10 18h4" />
        </svg>
    );
}

export function ChevronDownIcon(props: IconProps) {
    return (
        <svg {...baseProps} {...props}>
            <path d="m6 9 6 6 6-6" />
        </svg>
    );
}

export function ExternalLinkIcon(props: IconProps) {
    return (
        <svg {...baseProps} {...props}>
            <path d="M15 3h6v6" />
            <path d="M10 14 21 3" />
            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
        </svg>
    );
}

export function SparkIcon(props: IconProps) {
    return (
        <svg {...baseProps} {...props}>
            <path d="M12 3v4" />
            <path d="M12 17v4" />
            <path d="M3 12h4" />
            <path d="M17 12h4" />
            <path d="m18.36 5.64-2.83 2.83" />
            <path d="m8.47 15.53-2.83 2.83" />
            <path d="m5.64 5.64 2.83 2.83" />
            <path d="m15.53 15.53 2.83 2.83" />
        </svg>
    );
}

export function PanelRightIcon(props: IconProps) {
    return (
        <svg {...baseProps} {...props}>
            <rect width="18" height="18" x="3" y="3" rx="2" />
            <path d="M15 3v18" />
        </svg>
    );
}
