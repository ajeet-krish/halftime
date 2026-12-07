import { useEffect, useRef } from "react";
import { CloseIcon, SearchIcon } from "./Icons";

interface SearchFilterBarProps {
    query: string;
    onQueryChange: (q: string) => void;
    activeLeague: string;
    onLeagueChange: (league: string) => void;
    leagues: string[];
    liveOnly: boolean;
    onLiveOnlyChange: (v: boolean) => void;
    resultCount: number;
    totalCount: number;
}

export function SearchFilterBar({
    query,
    onQueryChange,
    activeLeague,
    onLeagueChange,
    leagues,
    liveOnly,
    onLiveOnlyChange,
    resultCount,
    totalCount,
}: SearchFilterBarProps) {
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            const isEditable =
                target !== null &&
                (target.tagName === "INPUT" ||
                    target.tagName === "TEXTAREA" ||
                    target.tagName === "SELECT" ||
                    target.isContentEditable);

            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
                e.preventDefault();
                inputRef.current?.focus();
                inputRef.current?.select();
                return;
            }

            if (e.key === "/" && !isEditable) {
                e.preventDefault();
                inputRef.current?.focus();
            }
        };

        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, []);

    const isFiltered =
        query.trim() !== "" || activeLeague !== "ALL" || liveOnly;

    return (
        <section
            className="search-filter-bar"
            aria-label="Search and filter matches"
        >
            <div className="search-pill">
                <SearchIcon className="search-icon" width={16} height={16} />
                <input
                    ref={inputRef}
                    type="search"
                    className="search-input"
                    value={query}
                    onChange={(e) => onQueryChange(e.currentTarget.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Escape") {
                            if (query !== "") {
                                e.stopPropagation();
                                onQueryChange("");
                            } else {
                                inputRef.current?.blur();
                            }
                        }
                    }}
                    placeholder="Search matches, teams, leagues, or markets..."
                    aria-label="Search matches, teams, leagues, or markets"
                />
                {query !== "" ? (
                    <button
                        type="button"
                        className="search-clear"
                        aria-label="Clear search"
                        onClick={() => {
                            onQueryChange("");
                            inputRef.current?.focus();
                        }}
                    >
                        <CloseIcon width={14} height={14} />
                    </button>
                ) : (
                    <kbd className="search-kbd" aria-hidden="true">
                        ⌘K
                    </kbd>
                )}
            </div>

            <div className="filter-pills" role="group" aria-label="League and status filters">
                <button
                    type="button"
                    className={`filter-pill${activeLeague === "ALL" && !liveOnly ? " is-active" : ""}`}
                    onClick={() => {
                        onLeagueChange("ALL");
                        onLiveOnlyChange(false);
                    }}
                >
                    All
                </button>
                <button
                    type="button"
                    className={`filter-pill filter-pill-live${liveOnly ? " is-active" : ""}`}
                    onClick={() => onLiveOnlyChange(!liveOnly)}
                    aria-pressed={liveOnly}
                >
                    <span className="filter-live-dot" aria-hidden="true" />
                    Live
                </button>
                {leagues.map((league) => (
                    <button
                        type="button"
                        key={league}
                        className={`filter-pill${activeLeague === league ? " is-active" : ""}`}
                        onClick={() =>
                            onLeagueChange(activeLeague === league ? "ALL" : league)
                        }
                        aria-pressed={activeLeague === league}
                    >
                        {league}
                    </button>
                ))}
                {isFiltered && (
                    <span className="filter-count" aria-live="polite">
                        {resultCount} / {totalCount}
                    </span>
                )}
            </div>
        </section>
    );
}
