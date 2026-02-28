import React from "react";
import { Link } from "react-router-dom";

export const Navbar: React.FC = () => {
    return (
        <nav style={{
            height: "64px",
            width: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 24px",
            background: "var(--hero-background, #ffffff)",
            borderBottom: "1px solid rgba(0,0,0,0.05)",
            boxShadow: "0 2px 4px rgba(0,0,0,0.02)",
            zIndex: 1100,
            flexShrink: 0
        }}>
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <Link to="/" style={{ textDecoration: "none", display: "flex", alignItems: "center", gap: "8px" }}>
                    <div style={{
                        width: "32px",
                        height: "32px",
                        backgroundColor: "var(--brand-green)",
                        borderRadius: "8px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "white",
                        fontWeight: "bold",
                        fontSize: "20px"
                    }}>
                        G
                    </div>
                    <span style={{
                        fontSize: "20px",
                        fontWeight: "700",
                        color: "#11181C",
                        letterSpacing: "-0.5px"
                    }}>
                        GreenPath
                    </span>
                </Link>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "24px" }}>
                <Link to="/marketplace" style={{
                    textDecoration: "none",
                    color: "#666",
                    fontSize: "14px",
                    fontWeight: "500",
                    transition: "color 0.2s"
                }}>
                    Marketplace
                </Link>
                <div style={{
                    width: "36px",
                    height: "36px",
                    borderRadius: "50%",
                    backgroundColor: "#f0f2f5",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                    border: "1px solid #eee"
                }}>
                    👤
                </div>
            </div>
        </nav>
    );
};
