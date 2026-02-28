import React, { useState, useEffect, useRef } from 'react';

export interface Location {
    name: string;
    lat: number;
    lon: number;
}

interface Props {
    placeholder: string;
    onSelect: (location: Location | null) => void;
    initialValue?: string;
    icon?: string;
}

const LocationSearchInput: React.FC<Props> = ({ placeholder, onSelect, initialValue = "", icon = "📍" }) => {
    const [query, setQuery] = useState(initialValue);
    const [suggestions, setSuggestions] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [showDropdown, setShowDropdown] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const timeoutRef = useRef<any>(null);

    useEffect(() => {
        if (timeoutRef.current) clearTimeout(timeoutRef.current);

        if (query.length < 3) {
            setSuggestions([]);
            return;
        }

        timeoutRef.current = setTimeout(async () => {
            setLoading(true);
            try {
                const response = await fetch(
                    `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&addressdetails=1&limit=5`
                );
                const data = await response.json();
                setSuggestions(data);
                setShowDropdown(true);
            } catch (error) {
                console.error("Geocoding error:", error);
            } finally {
                setLoading(false);
            }
        }, 300);

        return () => {
            if (timeoutRef.current) clearTimeout(timeoutRef.current);
        };
    }, [query]);

    // Handle click outside to close dropdown
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setShowDropdown(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const handleSelect = (s: any) => {
        const location: Location = {
            name: s.display_name,
            lat: parseFloat(s.lat),
            lon: parseFloat(s.lon)
        };
        setQuery(s.display_name);
        setShowDropdown(false);
        onSelect(location);
    };

    const handleClear = () => {
        setQuery("");
        setSuggestions([]);
        onSelect(null);
    };

    return (
        <div className="location-search-container" style={{ position: "relative", width: "100%" }}>
            <div style={{ position: "relative" }}>
                <span style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", zIndex: 1 }}>
                    {icon}
                </span>
                <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={placeholder}
                    style={{
                        width: "100%",
                        padding: "12px 40px",
                        borderRadius: "12px",
                        border: "1px solid #e2e8f0",
                        fontSize: "14px",
                        backgroundColor: "#f8fafc",
                        outline: "none"
                    }}
                />
                {loading && (
                    <div style={{ position: "absolute", right: "40px", top: "50%", transform: "translateY(-50%)" }}>
                        <div className="mini-spinner" style={{ width: "14px", height: "14px", border: "2px solid #ddd", borderTop: "2px solid #22c55e", borderRadius: "50%", animation: "spin 1s linear infinite" }} />
                    </div>
                )}
                {query && (
                    <button
                        onClick={handleClear}
                        style={{ position: "absolute", right: "12px", top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: "#94a3b8" }}
                    >
                        ✕
                    </button>
                )}
            </div>

            {showDropdown && suggestions.length > 0 && (
                <div ref={dropdownRef} style={{
                    position: "absolute",
                    top: "100%",
                    left: 0,
                    right: 0,
                    background: "white",
                    borderRadius: "12px",
                    boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1)",
                    zIndex: 2000,
                    maxHeight: "300px",
                    overflowY: "auto",
                    marginTop: "4px",
                    border: "1px solid #e2e8f0"
                }}>
                    {suggestions.map((s, idx) => (
                        <div
                            key={idx}
                            onClick={() => handleSelect(s)}
                            style={{
                                padding: "12px 16px",
                                cursor: "pointer",
                                fontSize: "13px",
                                borderBottom: idx < suggestions.length - 1 ? "1px solid #f1f5f9" : "none",
                                display: "flex",
                                flexDirection: "column",
                                gap: "2px"
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#f8fafc")}
                            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                        >
                            <span style={{ fontWeight: "600", color: "#1e293b" }}>{s.name}</span>
                            <span style={{ fontSize: "11px", color: "#64748b" }}>{s.display_name}</span>
                        </div>
                    ))}
                </div>
            )}
            <style>{`
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
      `}</style>
        </div>
    );
};

export default LocationSearchInput;
