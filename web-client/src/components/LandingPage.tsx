import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './LandingPage.css';

const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 40);
    };
    window.addEventListener('scroll', handleScroll);

    // Fade-up animation observer
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('show');
        }
      });
    }, { threshold: 0.15 });

    document.querySelectorAll('.fade-up').forEach(el => observer.observe(el));

    return () => {
      window.removeEventListener('scroll', handleScroll);
      observer.disconnect();
    };
  }, []);

  const handleStart = (e: React.MouseEvent) => {
    e.preventDefault();
    navigate('/dashboard');
  };

  return (
    <div className="landing-wrapper">
      <header className={`header ${scrolled ? 'scrolled' : ''}`}>
        <div className="logo" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{
            width: "32px",
            height: "32px",
            background: "linear-gradient(135deg, #1a7a45, #22c55e)",
            borderRadius: "8px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "white",
            fontWeight: "800",
            fontSize: "18px",
            boxShadow: "0 4px 12px rgba(34, 197, 94, 0.2)"
          }}>G</div>
          <span>GreenPath</span>
        </div>
        <nav className="nav">
          <a href="#features">Features</a>
          <a href="#how">How It Works</a>
          <a href="#impact">Impact</a>
          <button className="btn btn-primary" onClick={handleStart}>Start Routing</button>
        </nav>
      </header>

      <section className="hero">
        <div className="hero-content fade-up">
          <h1>Navigate Smarter. Go Green.</h1>
          <p>GreenPath uses AI-powered eco-routing combined with real-time AQI, traffic, and weather data to find the cleanest path — not just the fastest.</p>
          <div className="hero-buttons">
            <button className="btn btn-primary" onClick={handleStart}>Calculate My Eco Route</button>
            <a className="btn btn-secondary" href="#how">See How It Works</a>
          </div>
        </div>
        <div className="hero-visual fade-up">
          <svg className="route-svg" viewBox="0 0 400 320" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="routeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#1a7a45" />
                <stop offset="100%" stop-color="#4ade80" />
              </linearGradient>
            </defs>
            <circle className="node-pulse" cx="60" cy="260" r="12" />
            <circle className="node-pulse" cx="340" cy="60" r="12" />
            <path id="routePath" className="route-path" d="M60,260 C60,140 180,180 200,120 C220,60 300,100 340,60" fill="none" stroke="url(#routeGrad)" strokeWidth="4" strokeLinecap="round" />
            <circle className="node" cx="60" cy="260" r="10" fill="#22c55e" />
            <circle className="node" cx="340" cy="60" r="10" fill="#22c55e" />
            <circle r="6" fill="#22c55e">
              <animateMotion dur="3s" repeatCount="indefinite">
                <mpath href="#routePath" />
              </animateMotion>
            </circle>
          </svg>
        </div>
      </section>

      <section className="trust fade-up">
        <div className="trust-items">
          <div className="trust-item"><span className="trust-icon">🌬️</span>AQI</div>
          <div className="trust-item"><span className="trust-icon">🚗</span>Traffic</div>
          <div className="trust-item"><span className="trust-icon">🌦️</span>Weather</div>
          <div className="trust-item"><span className="trust-icon">🤖</span>AI Optimization</div>
        </div>
        <p>Powered by real-time environmental intelligence</p>
      </section>

      <section className="section" id="features">
        <h2 className="section-title fade-up">Intelligent Features</h2>
        <p className="section-sub fade-up">Tools that make every journey cleaner and smarter.</p>
        <div className="cards">
          <div className="card fade-up">
            <div className="card-icon">🗺️</div>
            <h3>AI Eco Routing</h3>
            <p>Routes optimized by combining traffic, AQI, and weather data to minimize your environmental exposure.</p>
          </div>
          <div className="card fade-up">
            <div className="card-icon">📊</div>
            <h3>Credit Tracking</h3>
            <p>Real-time measurement of credits earned per trip, with cumulative dashboards and exportable reports.</p>
          </div>
          <div className="card fade-up">
            <div className="card-icon">🏙️</div>
            <h3>Digital Twin Simulation</h3>
            <p>Test city-scale routing scenarios with a digital twin model before deploying changes.</p>
          </div>
          <div className="card fade-up">
            <div className="card-icon">🏆</div>
            <h3>Green Rewards</h3>
            <p>Earn credits for eco-friendly routes. Redeem rewards and track your sustainability rank.</p>
          </div>
        </div>
      </section>

      <section className="section" id="how">
        <h2 className="section-title fade-up">How It Works</h2>
        <p className="section-sub fade-up">Four simple steps to a cleaner commute.</p>
        <div className="steps">
          <div className="step fade-up"><div className="step-num">1</div><h3>Enter Route</h3><p>Type your origin and destination to begin.</p></div>
          <div className="step fade-up"><div className="step-num">2</div><h3>AI Finds Hotspots</h3><p>Our engine scans AQI, traffic, and weather hotspots in real time.</p></div>
          <div className="step fade-up"><div className="step-num">3</div><h3>Eco Route Generated</h3><p>An optimized route avoiding high-pollution zones is created instantly.</p></div>
          <div className="step fade-up"><div className="step-num">4</div><h3>Earn Credits</h3><p>Complete the trip and watch your credits stack up.</p></div>
        </div>
      </section>

      <footer className="final-cta">
        <h2 className="fade-up">Join the movement toward cleaner cities.</h2>
        <p className="fade-up">Every route matters. Start yours today.</p>
        <button className="btn btn-primary fade-up" onClick={handleStart}>Start My Green Journey</button>
      </footer>
    </div>
  );
};

export default LandingPage;
