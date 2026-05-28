import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { HistoryModal } from "./HistoryModal";

export const Navbar: React.FC = () => {
    const { user, isAuthenticated, logout } = useAuth();
    const [showUserMenu, setShowUserMenu] = useState(false);
    const [showHistoryModal, setShowHistoryModal] = useState(false);

    const handleLogout = () => {
        logout();
        setShowUserMenu(false);
    };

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
                <Link to="/" style={{ textDecoration: "none", display: "flex", alignItems: "center", gap: "10px" }}>
                    <div style={{
                        width: "36px",
                        height: "36px",
                        background: "linear-gradient(135deg, #1a7a45, #22c55e)",
                        borderRadius: "10px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "white",
                        fontWeight: "800",
                        fontSize: "22px",
                        boxShadow: "0 4px 12px rgba(34, 197, 94, 0.25)"
                    }}>
                        G
                    </div>
                    <span style={{
                        fontSize: "22px",
                        fontWeight: "800",
                        color: "#11181C",
                        letterSpacing: "-0.5px",
                        fontFamily: "'Outfit', sans-serif"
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

                {/* User Menu */}
                <div style={{ position: "relative" }}>
                    <button
                        onClick={() => setShowUserMenu(!showUserMenu)}
                        style={{
                            width: "36px",
                            height: "36px",
                            borderRadius: "50%",
                            backgroundColor: isAuthenticated ? "#22c55e" : "#f0f2f5",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            cursor: "pointer",
                            border: isAuthenticated ? "2px solid #16a34a" : "1px solid #eee",
                            color: isAuthenticated ? "white" : "black",
                            fontWeight: "bold",
                            fontSize: "18px",
                            transition: "all 0.2s",
                            background: isAuthenticated 
                                ? "linear-gradient(135deg, #22c55e, #16a34a)" 
                                : "#f0f2f5"
                        }}
                        title={isAuthenticated ? user?.name : "Not logged in"}
                    >
                        {isAuthenticated 
                            ? (user?.name?.[0] || 'U').toUpperCase() 
                            : '👤'
                        }
                    </button>

                    {showUserMenu && (
                        <div style={{
                            position: "absolute",
                            top: "48px",
                            right: 0,
                            background: "white",
                            border: "1px solid #eee",
                            borderRadius: "8px",
                            boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
                            minWidth: "200px",
                            zIndex: 1000
                        }}>
                            {isAuthenticated ? (
                                <>
                                    <div style={{
                                        padding: "12px 16px",
                                        borderBottom: "1px solid #eee",
                                        fontSize: "13px"
                                    }}>
                                        <div style={{ fontWeight: "600", color: "#222" }}>
                                            {user?.name}
                                        </div>
                                        <div style={{ color: "#666", fontSize: "12px" }}>
                                            {user?.email}
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => {
                                            setShowHistoryModal(true);
                                            setShowUserMenu(false);
                                        }}
                                        style={{
                                            width: "100%",
                                            padding: "10px 16px",
                                            border: "none",
                                            background: "none",
                                            color: "#16a34a",
                                            fontSize: "13px",
                                            fontWeight: "500",
                                            cursor: "pointer",
                                            textAlign: "left",
                                            transition: "background-color 0.2s",
                                            borderBottom: "1px solid #eee"
                                        }}
                                        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#f0fdf4")}
                                        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                                    >
                                        📜 My Credits History
                                    </button>
                                    <button
                                        onClick={handleLogout}
                                        style={{
                                            width: "100%",
                                            padding: "10px 16px",
                                            border: "none",
                                            background: "none",
                                            color: "#ef4444",
                                            fontSize: "13px",
                                            fontWeight: "500",
                                            cursor: "pointer",
                                            textAlign: "left",
                                            transition: "background-color 0.2s"
                                        }}
                                        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "#fef2f2")}
                                        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                                    >
                                        🚪 Logout
                                    </button>
                                </>
                            ) : (
                                <div style={{
                                    padding: "12px 16px",
                                    fontSize: "13px",
                                    color: "#666"
                                }}>
                                    Please login to access full features
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            <HistoryModal 
              isOpen={showHistoryModal} 
              onClose={() => setShowHistoryModal(false)} 
            />
        </nav>
    );
};
