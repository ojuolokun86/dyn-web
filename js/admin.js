// Instagram-style Hall of Fame Poster Generator
async function downloadHallOfFameAsImage() {
    try {
        // Fetch Hall of Fame data from API
        const response = await fetch(`${API_BASE_URL}/admin/hall-of-fame-web`);
        const result = await response.json();
        
        if (!result.success) {
            alert('Failed to load Hall of Fame data');
            return;
        }
        
        const leagueData = result.data;
        
        // Create hidden container for poster generation
        const posterContainer = document.createElement('div');
        posterContainer.id = 'hof-poster-container';
        posterContainer.style.cssText = `
            position: fixed;
            top: -9999px;
            left: -9999px;
            width: 1080px;
            background: #ffffff;
            padding: 60px;
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            color: #333333;
            box-sizing: border-box;
            z-index: -9999;
        `;
        
        // Build poster HTML from raw API data
        let posterHTML = `
            <div style="text-align: center; margin-bottom: 60px;">
                <h1 style="font-size: 48px; font-weight: bold; margin: 0; color: #FFD700; text-shadow: 2px 2px 4px rgba(0,0,0,0.3);">
                    👑 HALL OF FAME
                </h1>
                <h2 style="font-size: 24px; font-weight: 600; margin: 10px 0; color: #666666;">
                    DYNAMIC EFOOTBALL COMMUNITY
                </h2>
                <p style="font-size: 14px; margin: 0; color: #999999;">
                    ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
                </p>
            </div>
        `;
        
        // Process each league from API data
        Object.keys(leagueData).forEach((leagueName, leagueIndex) => {
            const players = leagueData[leagueName];
            
            // League header
            posterHTML += `
                <div style="margin-bottom: ${leagueIndex > 0 ? '40px' : '0'};">
                    <h3 style="font-size: 32px; font-weight: bold; margin: 0 0 15px 0; color: #FFD700;">
                        ${leagueName.toUpperCase()}
                    </h3>
                    <div style="height: 2px; background: linear-gradient(90deg, #FFD700, #FFA500); margin: 0 0 25px 0; border-radius: 1px;"></div>
            `;
            
            // Process each player in this league
            Object.keys(players).forEach((playerName, playerIndex) => {
                const player = players[playerName];
                const wins = player.wins;
                const winCount = wins.length;
                
                // Player section
                posterHTML += `
                    <div style="margin-bottom: ${playerIndex > 0 ? '25px' : '0'};">
                        <div style="font-size: 20px; font-weight: bold; margin: 0 0 5px 0; color: #333333;">
                            ${playerName}
                        </div>
                        <div style="font-size: 16px; font-weight: 600; margin: 0 0 10px 0; color: #666666;">
                            ${winCount}x Winner
                        </div>
                        <div style="font-size: 14px; color: #888888; line-height: 1.6;">
                `;
                
                // List ALL wins for this player
                wins.forEach((win, winIndex) => {
                    const isLast = winIndex === wins.length - 1;
                    posterHTML += `
                        • ${win.team_name} – Season ${win.season}${isLast ? '' : '<br>'}
                    `;
                });
                
                posterHTML += `
                        </div>
                    </div>
                `;
            });
            
            posterHTML += `</div>`;
        });
        
        posterContainer.innerHTML = posterHTML;
        document.body.appendChild(posterContainer);
        
        // Load html2canvas if not already loaded
        if (typeof html2canvas === 'undefined') {
            const script = document.createElement('script');
            script.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
            script.onload = () => captureAndDownload();
            document.head.appendChild(script);
        } else {
            captureAndDownload();
        }
        
        async function captureAndDownload() {
            try {
                // Capture the poster with auto height
                const canvas = await html2canvas(posterContainer, {
                    scale: 2,
                    useCORS: true,
                    backgroundColor: "#ffffff",
                    width: 1080,
                    height: posterContainer.scrollHeight
                });
                
                // Convert to blob and download
                canvas.toBlob((blob) => {
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = `hall-of-fame-instagram-${new Date().toISOString().split('T')[0]}.png`;
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    URL.revokeObjectURL(url);
                    
                    // Clean up the temporary container
                    document.body.removeChild(posterContainer);
                }, 'image/png');
                
            } catch (error) {
                console.error('Error generating poster:', error);
                alert('Failed to generate Hall of Fame poster');
                document.body.removeChild(posterContainer);
            }
        }
        
    } catch (error) {
        console.error('Error in downloadHallOfFameAsImage:', error);
        alert('Failed to generate Hall of Fame poster');
    }
}

// Dashboard State
let dashboardState = {
    contenders: [],
    votes: [],
    spectators: [],
    selectedSection: 'overview',
    pointTableValues: {} // Store default_points for each point table
};
let selectedContenderSource = null;
let shouldReconcileTrophyHistory = false;

// Initialize Dashboard
document.addEventListener('DOMContentLoaded', async () => {
    await checkAuthentication();
    loadDashboardData();
    setupEventListeners();
    loadAdminInfo();
    showSuperadminUIIfNeeded();
    
    // Debug: Ensure overview section is visible
    setTimeout(() => {
        const overviewSection = document.getElementById('overview');
        const overviewNav = document.querySelector('[data-section="overview"]');
        
        if (overviewSection && overviewNav) {
            overviewSection.classList.add('active');
            overviewNav.classList.add('active');
        }
    }, 100);
    setupMobileSidebar();
});

// Check if user is authenticated
async function checkAuthentication() {
    const token = localStorage.getItem('adminToken');
    if (!token) {
        window.location.href = 'admin-login.html';
        return;
    }
    
    // Validate token with a quick API call
    try {
        const response = await authenticatedFetch(`${API_BASE_URL}/events`);
        if (!response) return; // Redirect happened in authenticatedFetch
        
        const result = await response.json();
        if (!result.success) {
            // Token exists but API says it's invalid
            localStorage.removeItem('adminToken');
            localStorage.removeItem('adminUser');
            window.location.href = 'admin-login.html';
        }
    } catch (error) {
        // If API call fails, assume token is invalid and redirect
        console.error('Token validation failed:', error);
        localStorage.removeItem('adminToken');
        localStorage.removeItem('adminUser');
        window.location.href = 'admin-login.html';
    }
}

// Load admin info
function loadAdminInfo() {
    const admin = JSON.parse(localStorage.getItem('adminUser')) || { username: 'Admin' };
    document.getElementById('adminUsername').textContent = admin.username;
}

// Show superadmin-only UI elements
function showSuperadminUIIfNeeded() {
    const admin = JSON.parse(localStorage.getItem('adminUser')) || {};
    if (admin.role === 'superadmin') {
        const nav = document.getElementById('navPendingRequests');
        if (nav) nav.style.display = 'block';
    }
}

// Setup Event Listeners
function setupEventListeners() {
    // Sidebar navigation
    document.querySelectorAll('.nav-item[data-section]').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const section = item.getAttribute('data-section');
            switchSection(section);
        });
    });

    // Forms
    document.getElementById('contenderForm')?.addEventListener('submit', handleAddContender);
    document.getElementById('contenderSourceType')?.addEventListener('change', handleContenderSourceTypeChange);
    document.getElementById('contenderSourceSearch')?.addEventListener('input', loadContenderSources);
    document.getElementById('eventForm')?.addEventListener('submit', handleCreateEvent);
    document.getElementById('eventVoteForm')?.addEventListener('submit', handleCreateVoteTables);
    document.getElementById('eventVoteFormInline')?.addEventListener('submit', handleCreateVoteTablesInline);
    document.getElementById('voteEventSelectInline')?.addEventListener('change', loadVoteTablesList);
    document.getElementById('deleteSelectedEventBtn')?.addEventListener('click', handleDeleteSelectedEventFromVotes);
    document.getElementById('pointTableForm')?.addEventListener('submit', handleCreatePointTable);
    document.getElementById('awardPointsFormElement')?.addEventListener('submit', handleAwardPoints);
    document.getElementById('pastWinnerForm')?.addEventListener('submit', handleAddPastWinner);
    document.getElementById('trophyCategoryForm')?.addEventListener('submit', handleAddTrophyCategory);
    document.getElementById('contenderName')?.addEventListener('input', () => {
        if (!selectedContenderSource) loadContenderTrophyStats();
    });
    document.getElementById('contenderEventSelect')?.addEventListener('change', loadContenderTrophyStats);
    document.getElementById('awardPointEventSelect')?.addEventListener('change', async () => {
        // Ensure point-tables load first, then contenders — prevents race conditions
        await loadPointTablesForAward();
        await loadContendersForPoints();
    });
    document.getElementById('awardPointContenderSelect')?.addEventListener('change', filterAvailablePointTables);
    document.getElementById('awardPointTableSelect')?.addEventListener('change', () => { calculateTotalPoints(); filterContendersByPointTable(); });
    document.getElementById('awardPointAmount')?.addEventListener('input', calculateTotalPoints);
    
    // Edit/Delete points listeners
    document.getElementById('editPointEventSelect')?.addEventListener('change', loadPointTablesForEditSelect);
    document.getElementById('editPointTableSelect')?.addEventListener('change', loadPointAwardsForEdit);

    // File inputs
    document.getElementById('contenderPictures')?.addEventListener('change', handlePictureSelect);
    document.getElementById('contenderVideos')?.addEventListener('change', handleVideoSelect);

    // Analytics
    document.getElementById('analyticsEventSelect')?.addEventListener('change', () => {
        updateAnalyticsPosterAvailability();
        loadPointRanking();
    });
    document.getElementById('downloadSeasonPosterBtn')?.addEventListener('click', () =>
        downloadAnalyticsPoster('season', 'branded')
    );
    document.getElementById('downloadAiSeasonPosterBtn')?.addEventListener('click', () =>
        downloadAnalyticsPoster('season', 'ai')
    );
    document.getElementById('downloadWinnerPosterBtn')?.addEventListener('click', () =>
        downloadAnalyticsPoster('winner', 'ai')
    );
    document.getElementById('contenderPosterEventSelect')?.addEventListener('change', () => updateContenderPosterAvailability());
    document.getElementById('downloadContenderSeasonPosterBtn')?.addEventListener('click', () =>
        downloadContenderPoster('season', 'branded')
    );
    document.getElementById('downloadContenderAiSeasonPosterBtn')?.addEventListener('click', () =>
        downloadContenderPoster('season', 'ai')
    );
    document.getElementById('downloadContenderWinnerPosterBtn')?.addEventListener('click', () =>
        downloadContenderPoster('winner', 'ai')
    );
}

// Switch Dashboard Section
function switchSection(sectionId) {
    // Update active nav item
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
    });
    document.querySelector(`[data-section="${sectionId}"]`).classList.add('active');

    // Update page title
    const titles = {
        'overview': 'Dashboard Overview',
        'events': 'Event Management',
        'contenders': 'Manage Contenders',
        'votes': 'Manage Votes',
        'spectators': 'Spectators',
        'analytics': 'Analytics',
        'past-winners': 'Past Winners Management',
        'hall-of-fame': 'Hall of Fame Management'
    };
    document.getElementById('pageTitle').textContent = titles[sectionId] || 'Dashboard';

    // Display active section
    document.querySelectorAll('.content-section').forEach(section => {
        section.classList.remove('active');
    });
    document.getElementById(sectionId).classList.add('active');

    dashboardState.selectedSection = sectionId;
    if (sectionId === 'pending-requests') {
        if (typeof loadPendingRequests === 'function') loadPendingRequests();
    }
    if (sectionId === 'analytics') {
        if (typeof loadPointRanking === 'function') loadPointRanking();
    }
    if (sectionId === 'past-winners') {
        if (typeof loadPastWinnersList === 'function') loadPastWinnersList();
    }
    if (sectionId === 'events') {
        loadTrophyCategories().catch(error => {
            const message = document.getElementById('trophyCategoryMessage');
            if (message) {
                message.innerHTML = `<div class="message error">${escapeHtml(error.message)}</div>`;
            }
        });
    }
    if (sectionId === 'hall-of-fame') {
        if (typeof loadHallOfFameList === 'function') loadHallOfFameList();
    }
}

// Load Dashboard Data
function loadDashboardData() {
    dashboardState.spectators = JSON.parse(localStorage.getItem('spectators')) || [];

    // Load events and then fetch contenders from backend for each event
    loadEvents();
    fetchAllContenders().then(() => {
        updateDashboardStats();
        loadContendersList();
    }).catch(err => {
        // Fallback to localStorage if API fails
        console.error('Error fetching contenders from API:', err);
        dashboardState.contenders = JSON.parse(localStorage.getItem('contenders')) || [];
        updateDashboardStats();
        loadContendersList();
    });

    loadSpectatorsList();
}

// Fetch contenders for all events and populate dashboardState.contenders
async function fetchAllContenders() {
    dashboardState.contenders = [];

    try {
        const eventsRes = await authenticatedFetch(`${API_BASE_URL}/events`);
        if (!eventsRes) return; // Redirect happened
        
        const eventsResult = await eventsRes.json();
        if (!eventsResult.success) return;

        const events = eventsResult.data || [];

        for (const ev of events) {
            try {
                const res = await fetch(`${API_BASE_URL}/events/${ev.id}/contenders`);
                const result = await res.json();
                if (result.success && Array.isArray(result.data)) {
                    // tag contenders with event info AND event status
                    const tagged = result.data.map(c => ({ 
                        ...c, 
                        eventName: ev.name,
                        eventStatus: ev.status,
                        eventId: ev.id
                    }));
                    dashboardState.contenders.push(...tagged);
                }
            } catch (err) {
                console.warn('Failed to load contenders for event', ev.id, err);
            }
        }

        // Persist a snapshot for offline editing (keeps backward compatibility)
        localStorage.setItem('contenders', JSON.stringify(dashboardState.contenders));
    } catch (err) {
        throw err;
    }
}

// Update Dashboard Stats
function updateDashboardStats() {
    // Count all contenders from events that haven't closed or announced winner
    const activeContenders = dashboardState.contenders.filter(c => 
        c.eventStatus !== 'closed' && c.eventStatus !== 'winner_announced'
    );
    document.getElementById('totalContenders').textContent = activeContenders.length;
    document.getElementById('totalSpectators').textContent = dashboardState.spectators.length;
}

// ===== CONTENDER MANAGEMENT =====
let selectedPictures = [];
let selectedVideos = [];

function handlePictureSelect(e) {
    selectedPictures = Array.from(e.target.files);
    displayPicturePreview();
}

function handleVideoSelect(e) {
    selectedVideos = Array.from(e.target.files);
    displayVideoPreview();
}

function displayPicturePreview() {
    const preview = document.getElementById('picturePreview');
    preview.innerHTML = '';
    selectedPictures.forEach((file, index) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const div = document.createElement('div');
            div.className = 'preview-item';
            div.innerHTML = `
                <img src="${e.target.result}" alt="Preview">
                <button type="button" class="remove-btn" onclick="removePicture(${index})">×</button>
            `;
            preview.appendChild(div);
        };
        reader.readAsDataURL(file);
    });
}

function displayVideoPreview() {
    const preview = document.getElementById('videoPreview');
    preview.innerHTML = '';
    selectedVideos.forEach((file, index) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const div = document.createElement('div');
            div.className = 'preview-item';
            div.innerHTML = `
                <video controls style="max-height: 120px;">
                    <source src="${e.target.result}">
                </video>
                <button type="button" class="remove-btn" onclick="removeVideo(${index})">×</button>
            `;
            preview.appendChild(div);
        };
        reader.readAsDataURL(file);
    });
}

function removePicture(index) {
    selectedPictures.splice(index, 1);
    displayPicturePreview();
}

function removeVideo(index) {
    selectedVideos.splice(index, 1);
    displayVideoPreview();
}

async function handleAddContender(e) {
    e.preventDefault();

    const token = localStorage.getItem('adminToken');
    const eventId = document.getElementById('contenderEventSelect')?.value;
    const name = document.getElementById('contenderName')?.value;
    const description = document.getElementById('contenderDescription')?.value || '';
    const contenderClass = document.getElementById('contenderClass')?.value;
    const country = document.getElementById('contenderCountry')?.value;
    const emailEl = document.getElementById('contenderEmail');
    const email = emailEl ? emailEl.value : '';

    if (!eventId) {
        showMessage('contenderMessage', 'Please select an event!', 'error');
        return;
    }

    if (!name.trim()) {
        showMessage('contenderMessage', 'Contender name is required!', 'error');
        return;
    }

    const messageDiv = document.getElementById('contenderMessage');
    
    try {
        const response = await fetch(`${API_BASE_URL}/events/${eventId}/contenders`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({
                name,
                description,
                class: contenderClass,
                country,
                email,
                profileId: selectedContenderSource?.profile_id || null,
                sourceType: selectedContenderSource?.source_type || null,
                sourceId: selectedContenderSource?.source_id || null
            })
        });

        const result = await response.json();
        
        if (result.success) {
            const newContenderId = result.data.id;
            let mediaUpdated = false;
            let mediaData = {};

            const picFile = selectedPictures[0];
            if (picFile) {
                try {
                    const formData = new FormData();
                    formData.append('image', picFile);
                    const imageRes = await fetch(`${API_BASE_URL}/admin/contenders/upload-image`, {
                        method: 'POST',
                        headers: { 'Authorization': `Bearer ${token}` },
                        body: formData
                    });
                    const imageResult = await imageRes.json();
                    if (imageResult.success && imageResult.url) {
                        mediaData.picture = imageResult.url;
                        mediaUpdated = true;
                        console.log('✅ Picture uploaded via backend:', imageResult.url);
                    } else {
                        throw new Error(imageResult.error || 'Image upload failed');
                    }
                } catch (upErr) {
                    console.error('Backend profile upload failed:', upErr);
                }
            }

            const videoFile = selectedVideos[0];
            if (videoFile) {
                try {
                    const formData = new FormData();
                    formData.append('video', videoFile);
                    const videoRes = await fetch(`${API_BASE_URL}/events/${eventId}/contenders/${newContenderId}/upload-video`, {
                        method: 'POST',
                        headers: { 'Authorization': `Bearer ${token}` },
                        body: formData
                    });
                    const videoResult = await videoRes.json();
                    if (videoResult.success && videoResult.data && videoResult.data.video) {
                        mediaData.video = videoResult.data.video;
                        mediaUpdated = true;
                        console.log('✅ Video uploaded via backend');
                    }
                } catch (vidErr) {
                    console.error('Backend video upload failed:', vidErr);
                }
            }

            // Update contender with media URLs if any were uploaded
            if (mediaUpdated && Object.keys(mediaData).length > 0) {
                try {
                    const updateRes = await fetch(`${API_BASE_URL}/events/${eventId}/contenders/${newContenderId}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                        body: JSON.stringify(mediaData)
                    });
                    const updateResult = await updateRes.json();
                    if (!updateResult.success) {
                        console.warn('⚠️ Failed to save media URLs to database:', updateResult.error);
                    }
                } catch (err) {
                    console.error('⚠️ Error updating media URLs in database:', err);
                }
            }

            const trophyIssues = result.data?.trophy_sync?.issues || [];
            const trophyWarning = trophyIssues.length
                ? ` ${trophyIssues.length} trophy record(s) need attention before points can be applied.`
                : '';
            messageDiv.innerHTML = `<div class="message ${trophyIssues.length ? 'error' : 'success'}">✅ Contender added successfully.${trophyWarning}</div>`;
            document.getElementById('contenderForm').reset();
            selectedPictures = [];
            selectedVideos = [];
            selectedContenderSource = null;
            document.getElementById('picturePreview').innerHTML = '';
            document.getElementById('videoPreview').innerHTML = '';
            document.getElementById('contenderSourceType').value = 'new';
            handleContenderSourceTypeChange();
            
            // Refresh the contenders list to show the new entry with database values
            await fetchAllContenders();
            loadContendersList();
            
            setTimeout(() => toggleForm('contender-form'), 1500);
        } else {
            messageDiv.innerHTML = `<div class="message error">❌ ${result.error || result.message}</div>`;
        }
    } catch (error) {
        console.error('❌ Error adding contender:', error);
        messageDiv.innerHTML = `<div class="message error">❌ Error: ${error.message}</div>`;
    }
}

function handleContenderSourceTypeChange() {
    const type = document.getElementById('contenderSourceType')?.value || 'new';
    const picker = document.getElementById('contenderSourcePicker');
    const results = document.getElementById('contenderSourceResults');
    selectedContenderSource = null;

    if (type === 'new') {
        picker?.classList.add('hidden');
        if (results) results.innerHTML = '';
        return;
    }

    picker?.classList.remove('hidden');
    if (results) results.innerHTML = '<p class="empty-state">Loading people...</p>';
    loadContenderSources();
}

async function loadContenderSources() {
    const type = document.getElementById('contenderSourceType')?.value || 'new';
    const results = document.getElementById('contenderSourceResults');
    if (!results || type === 'new') return;

    try {
        const token = localStorage.getItem('adminToken');
        const search = document.getElementById('contenderSourceSearch')?.value || '';
        const response = await fetch(`${API_BASE_URL}/events/contender-sources?type=${encodeURIComponent(type)}&search=${encodeURIComponent(search)}`, {
            headers: { Authorization: `Bearer ${token}` }
        });
        const result = await response.json();
        const sources = result.success ? result.data : [];

        if (!sources.length) {
            results.innerHTML = '<p class="empty-state">No matching people found</p>';
            return;
        }

        results.innerHTML = sources.map((source, index) => `
            <button type="button" class="btn btn-secondary contender-source-option" data-source-index="${index}" style="display:block; width:100%; text-align:left; margin-top:8px;">
                <strong>${escapeHtml(source.name)}</strong>
                <span>${escapeHtml(source.email || source.class || 'Saved profile')}</span>
            </button>
        `).join('');

        results.querySelectorAll('.contender-source-option').forEach((button, index) => {
            button.addEventListener('click', () => selectContenderSource(sources[index]));
        });
    } catch (error) {
        console.error('Error loading contender sources:', error);
        results.innerHTML = '<p class="empty-state">Unable to load people</p>';
    }
}

function selectContenderSource(source) {
    selectedContenderSource = source;
    const setField = (id, value) => {
        const field = document.getElementById(id);
        if (field) field.value = value || '';
    };
    setField('contenderName', source.name);
    setField('contenderDescription', source.description);
    setField('contenderClass', source.class);
    setField('contenderCountry', source.country);
    setField('contenderEmail', source.email);
    loadContenderTrophyStats(source.name, source.profile_id);
    const picturePreview = document.getElementById('picturePreview');
    if (picturePreview) {
        picturePreview.innerHTML = source.picture
            ? `<div class="preview-item"><img src="${escapeHtml(source.picture)}" alt="${escapeHtml(source.name)} profile" style="max-height: 160px; max-width: 160px; object-fit: cover;"><p>Saved profile picture</p></div>`
            : '<p class="empty-state">No saved profile picture</p>';
    }
    document.getElementById('contenderSourceResults').innerHTML = `<p class="message success">Selected: ${escapeHtml(source.name)}</p>`;
}

async function loadContenderTrophyStats(playerName, profileId) {
    const statsElement = document.getElementById('contenderTrophyStats');
    const eventId = document.getElementById('contenderEventSelect')?.value;
    profileId = profileId || selectedContenderSource?.profile_id;
    const name = playerName || document.getElementById('contenderName')?.value?.trim();
    if (!statsElement) return;
    if (!name && !profileId) {
        statsElement.textContent = '';
        return;
    }

    const params = new URLSearchParams();
    if (profileId) params.set('profileId', profileId);
    if (name) params.set('playerName', name);
    if (eventId) params.set('eventId', eventId);

    statsElement.textContent = 'Checking trophy history...';
    try {
        const response = await fetch(`${API_BASE_URL}/admin/hall-of-fame-web/stats?${params}`);
        const result = await response.json();
        if (!result.success) throw new Error(result.error || 'Unable to load trophy history');
        const stats = result.data;
        const categoryBreakdown = Object.entries(stats.eventCategories || {})
            .map(([category, count]) => `${category}: ${count}`)
            .join(', ');
        statsElement.textContent = `Trophies — all-time: ${stats.allTimeTrophies}; selected event: ${stats.eventTrophies}${categoryBreakdown ? ` (${categoryBreakdown})` : ''}`;
    } catch (error) {
        console.error('Error loading contender trophy totals:', error);
        statsElement.textContent = `Trophy history unavailable: ${error.message}`;
    }
}

function loadContendersList() {
    const listDiv = document.getElementById('contendersList');
    
    if (dashboardState.contenders.length === 0) {
        listDiv.innerHTML = '<p class="empty-state">No contenders added yet</p>';
        return;
    }

    // Separate contenders by event status
    const activeContenders = dashboardState.contenders.filter(c => 
        c.eventStatus !== 'closed' && c.eventStatus !== 'winner_announced'
    );
    const pastContenders = dashboardState.contenders.filter(c => 
        c.eventStatus === 'closed' || c.eventStatus === 'winner_announced'
    );

    let html = '';

    // Active contenders section
    if (activeContenders.length > 0) {
        html += `
            <div class="contenders-section-header" style="margin-bottom: 20px; padding: 15px; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); border-radius: 10px; color: white;">
                <h3 style="margin: 0; font-size: 18px;">🎪 Active Contenders (${activeContenders.length})</h3>
                <p style="margin: 5px 0 0 0; font-size: 14px; opacity: 0.9;">These contenders are in active events and can be edited</p>
            </div>
        `;
        html += activeContenders.map(contender => renderContenderItem(contender, true)).join('');
    }

    // Past contenders section (read-only)
    if (pastContenders.length > 0) {
        html += `
            <div class="contenders-section-header" style="margin: 30px 0 20px 0; padding: 15px; background: linear-gradient(135deg, #6c757d 0%, #495057 100%); border-radius: 10px; color: white;">
                <h3 style="margin: 0; font-size: 18px;">📦 Past Contenders (${pastContenders.length})</h3>
                <p style="margin: 5px 0 0 0; font-size: 14px; opacity: 0.9;">These contenders are from closed events - view only</p>
            </div>
        `;
        html += pastContenders.map(contender => renderContenderItem(contender, false)).join('');
    }

    listDiv.innerHTML = html;
}

function renderContenderItem(contender, canEdit) {
    return `
        <div class="list-item ${!canEdit ? 'past-contender' : ''}">
            <div class="item-header" style="display:flex; align-items:center; gap:12px;">
                <div style="width:64px; height:64px; border-radius:8px; overflow:hidden; background:#f5f5f5; flex:0 0 64px;">
                    ${contender.picture ? `<img src="${escapeHtml(contender.picture)}" style="width:100%; height:100%; object-fit:cover;"/>` : `<div style="width:100%; height:100%; display:flex; align-items:center; justify-content:center; color:#999;">No</div>`}
                </div>
                <div style="flex:1;">
                    <h3 style="margin:0">${escapeHtml(contender.name)}</h3>
                    <div style="color:#777; font-size:0.9em;">${escapeHtml(contender.class || '')} • ${escapeHtml(contender.country || '')}</div>
                </div>
                <span class="item-badge">${contender.total_points || 0} pts</span>
                ${!canEdit ? '<span class="item-badge" style="background: #6c757d; margin-left: 10px;">CLOSED EVENT</span>' : ''}
            </div>
            <div class="item-details">
                <span><strong>Event:</strong> ${escapeHtml(contender.eventName || '')}</span>
                <span><strong>Class:</strong> ${escapeHtml(contender.class) || 'N/A'}</span>
                <span><strong>Country:</strong> ${escapeHtml(contender.country) || 'N/A'}</span>
                <span><strong>Media:</strong> ${contender.pictures || 0} pics, ${contender.videos || 0} videos</span>
            </div>
            ${contender.description ? `<p class="item-description">${escapeHtml(contender.description)}</p>` : ''}
            ${canEdit ? `
                <div class="item-actions">
                    <button class="btn btn-small btn-secondary" onclick="editContender('${contender.id}')">Edit</button>
                    <button class="btn btn-small btn-info" onclick="resendContenderEmail('${contender.id}')" title="Resend Email to Contender">📧</button>
                    <button class="btn btn-small btn-danger" onclick="deleteContender('${contender.id}')">Delete</button>
                </div>
            ` : `
                <div class="item-actions" style="opacity: 0.6; font-style: italic; color: #6c757d;">
                    🔒 View only - Event is closed
                </div>
            `}
        </div>
    `;
}

function deleteContender(id) {
    const contender = dashboardState.contenders.find(c => c.id === id);
    if (!contender) {
        alert('Contender not found');
        return;
    }

    // Prevent deletion if event is closed
    if (contender.eventStatus === 'closed' || contender.eventStatus === 'winner_announced') {
        alert('❌ Cannot delete contenders from closed events. This contender is archived for historical records.');
        return;
    }

    if (!confirm('Are you sure you want to delete this contender?')) return;

    (async () => {
        const token = localStorage.getItem('adminToken');
        const eventId = contender.event_id || contender.eventId;

        try {
            // Prefer event-scoped delete endpoint
            const endpoint = eventId ? `${API_BASE_URL}/events/${eventId}/contenders/${id}` : `${API_BASE_URL}/contenders/${id}`;
            const res = await fetch(endpoint, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const result = await res.json();
            if (result.success) {
                dashboardState.contenders = dashboardState.contenders.filter(c => c.id !== id);
                localStorage.setItem('contenders', JSON.stringify(dashboardState.contenders));
                updateDashboardStats();
                loadContendersList();
            } else {
                alert('Error deleting contender: ' + (result.error || result.message));
            }
        } catch (err) {
            alert('Error deleting contender: ' + err.message);
        }
    })();
}

function editContender(id) {
    const contender = dashboardState.contenders.find(c => c.id === id);
    if (!contender) return alert('Contender not found');

    // Prevent editing if event is closed
    if (contender.eventStatus === 'closed' || contender.eventStatus === 'winner_announced') {
        alert('❌ Cannot edit contenders from closed events. This contender is archived for historical records.');
        return;
    }

    // Build modal HTML
    const existing = document.getElementById('editContenderModal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'editContenderModal';
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
        <div class="modal-card">
            <h3>Edit Contender</h3>
            <form id="editContenderForm">
                <div class="modal-row">
                    <div class="modal-col">
                        <label>Name</label>
                        <input type="text" id="editContenderName" class="form-input" value="${escapeHtml(contender.name||'')}" required />
                    </div>
                    <div class="modal-col">
                        <label>Class / Category</label>
                        <input type="text" id="editContenderClass" class="form-input" value="${escapeHtml(contender.class||'')}" />
                    </div>
                </div>
                <div class="modal-row" style="margin-top:10px;">
                    <div class="modal-col">
                        <label>Country / Region</label>
                        <input type="text" id="editContenderCountry" class="form-input" value="${escapeHtml(contender.country||'')}" />
                    </div>
                    <div class="modal-col">
                        <label>Profile Picture (single)</label>
                        <div style="display:flex; gap:8px; align-items:center;">
                            <div class="file-preview" id="editPicPreview">${contender.picture ? `<img src="${escapeHtml(contender.picture)}"/>` : '<span style="color:#999">No image</span>'}</div>
                            <div>
                                <input type="file" id="editContenderPicture" accept="image/*" />
                                <div style="font-size:12px; color:#666; margin-top:6px;">Upload a single profile picture</div>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="modal-row" style="margin-top:10px;">
                    <div class="modal-col">
                        <label>Video Clip (optional)</label>
                        <div style="display:flex; gap:8px; align-items:center;">
                            <div class="file-preview" id="editVideoPreview">${contender.video ? `<video width="120" src="${escapeHtml(contender.video)}" controls></video>` : '<span style="color:#999">No clip</span>'}</div>
                            <div>
                                <input type="file" id="editContenderVideo" accept="video/*" />
                                <div style="font-size:12px; color:#666; margin-top:6px;">Upload one video clip (mp4/webm)</div>
                            </div>
                        </div>
                    </div>
                </div>
                <div style="margin-top:10px;">
                    <label>Description</label>
                    <textarea id="editContenderDescription" class="form-input" style="min-height:80px;">${escapeHtml(contender.description||'')}</textarea>
                </div>

                <div class="modal-actions">
                    <button type="button" class="btn btn-secondary" id="cancelEditContender">Cancel</button>
                    <button type="submit" class="btn btn-primary">Save Changes</button>
                </div>
            </form>
        </div>
    `;

    document.body.appendChild(modal);

    const fileInput = document.getElementById('editContenderPicture');
    const preview = document.getElementById('editPicPreview');
    const videoInput = document.getElementById('editContenderVideo');
    const videoPreview = document.getElementById('editVideoPreview');

    fileInput.addEventListener('change', (e) => {
        const f = e.target.files[0];
        if (!f) return;
        const r = new FileReader();
        r.onload = (ev) => {
            preview.innerHTML = `<img src="${ev.target.result}" alt="preview">`;
        };
        r.readAsDataURL(f);
    });

    if (videoInput) {
        videoInput.addEventListener('change', (e) => {
            const vf = e.target.files[0];
            if (!vf) return;
            try {
                const url = URL.createObjectURL(vf);
                videoPreview.innerHTML = `<video width="160" controls src="${url}"></video>`;
            } catch (err) {
                console.error('Video preview error', err);
            }
        });
    }

    document.getElementById('cancelEditContender').addEventListener('click', () => {
        modal.remove();
    });

    document.getElementById('editContenderForm').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const token = localStorage.getItem('adminToken');
        const updated = {
            name: document.getElementById('editContenderName').value.trim(),
            class: document.getElementById('editContenderClass').value.trim(),
            country: document.getElementById('editContenderCountry').value.trim(),
            description: document.getElementById('editContenderDescription').value.trim()
        };

        // Update metadata first (PUT)
        try {
            const eventId = contender.event_id || contender.eventId || contender.eventId || '';
            const endpoint = eventId ? `${API_BASE_URL}/events/${eventId}/contenders/${id}` : `${API_BASE_URL}/contenders/${id}`;
            const res = await fetch(endpoint, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify(updated)
            });
            const result = await res.json();
            if (!result.success) {
                alert('Error saving contender: ' + (result.error || result.message));
                return;
            }

            const picFile = document.getElementById('editContenderPicture').files[0];
            if (picFile) {
                try {
                    const formData = new FormData();
                    formData.append('image', picFile);
                    const imageRes = await fetch(`${API_BASE_URL}/admin/contenders/upload-image`, {
                        method: 'POST',
                        headers: { 'Authorization': `Bearer ${token}` },
                        body: formData
                    });
                    const imageResult = await imageRes.json();
                    if (imageResult.success && imageResult.url) {
                        updated.picture = imageResult.url;
                        contender.picture = imageResult.url;
                        console.log('✅ Picture uploaded via backend:', imageResult.url);
                    } else {
                        throw new Error(imageResult.error || 'Image upload failed');
                    }
                } catch (upErr) {
                    console.error('Backend profile upload failed:', upErr);
                    alert('Image upload failed. Please try again or use a smaller file.');
                    return;
                }
            }

            const videoFile = document.getElementById('editContenderVideo')?.files[0];
            if (videoFile) {
                try {
                    const formData = new FormData();
                    formData.append('video', videoFile);
                    const videoRes = await fetch(`${API_BASE_URL}/events/${eventId}/contenders/${id}/upload-video`, {
                        method: 'POST',
                        headers: { 'Authorization': `Bearer ${token}` },
                        body: formData
                    });
                    const videoResult = await videoRes.json();
                    if (videoResult.success && videoResult.data && videoResult.data.video) {
                        updated.video = videoResult.data.video;
                        contender.video = videoResult.data.video;
                    } else {
                        throw new Error(videoResult.error || 'Video upload failed');
                    }
                } catch (fallbackErr) {
                    console.error('Backend video upload failed:', fallbackErr);
                    alert('Video upload failed. Please try again or use a smaller file.');
                    return;
                }
            }

            // NOW update the database with picture/video URLs if they were uploaded
            if (updated.picture || updated.video) {
                try {
                    
                    const updateRes = await fetch(eventId ? `${API_BASE_URL}/events/${eventId}/contenders/${id}` : `${API_BASE_URL}/contenders/${id}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                        body: JSON.stringify(updated)
                    });
                    const updateResult = await updateRes.json();
                    if (!updateResult.success) {
                        console.warn('❌ Failed to save media URLs to database:', updateResult.error);
                    } else {
                        
                    }
                } catch (err) {
                    console.error('❌ Error updating media URLs in database:', err);
                }
            }

            // Re-fetch the contender from API to get fresh data with stored URLs
            try {
                const eventId = contender.event_id || contender.eventId || '';
                const fetchEndpoint = eventId ? `${API_BASE_URL}/events/${eventId}/contenders` : `${API_BASE_URL}/contenders`;
                const fetchRes = await fetch(fetchEndpoint, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const fetchResult = await fetchRes.json();
                if (fetchResult.success && Array.isArray(fetchResult.data)) {
                    const freshContender = fetchResult.data.find(c => c.id === id);
                    if (freshContender) {
                        
                        // Update the local copy with fresh data from DB (includes stored picture/video URLs)
                        const idx = dashboardState.contenders.findIndex(c => c.id === id);
                        if (idx !== -1) {
                            dashboardState.contenders[idx] = { ...dashboardState.contenders[idx], ...freshContender };
                            
                        }
                    } else {
                        console.warn('⚠️ Fresh contender not found in API response');
                    }
                }
            } catch (fetchErr) {
                console.warn('Could not re-fetch contender after update:', fetchErr);
                // Fallback: at least update with what we know
                Object.assign(contender, updated);
            }

            loadContendersList();
            modal.remove();
        } catch (err) {
            console.error('Error updating contender:', err);
            alert('Error updating contender: ' + err.message);
        }
    });
}

// ===== VOTE MANAGEMENT =====
// ===== SPECTATORS MANAGEMENT =====
function loadSpectatorsList() {
    // Mock spectator data
    const mockSpectators = [
        { id: 1, name: 'John Doe', visits: 5, lastSeen: new Date(Date.now() - 1000000).toLocaleString() },
        { id: 2, name: 'Jane Smith', visits: 3, lastSeen: new Date(Date.now() - 2000000).toLocaleString() },
        { id: 3, name: 'Mike Johnson', visits: 8, lastSeen: new Date(Date.now() - 500000).toLocaleString() }
    ];

    document.getElementById('onlineSpectators').textContent = Math.floor(Math.random() * 50) + 10;
    document.getElementById('totalVisits').textContent = Math.floor(Math.random() * 500) + 100;
    document.getElementById('avgSession').textContent = Math.floor(Math.random() * 30) + 5 + 'm';

    const listDiv = document.getElementById('spectatorsList');
    listDiv.innerHTML = mockSpectators.map(spec => `
        <div class="list-item">
            <div class="item-header">
                <h3>${escapeHtml(spec.name)}</h3>
            </div>
            <div class="item-details">
                <span><strong>Visits:</strong> ${spec.visits}</span>
                <span><strong>Last Seen:</strong> ${spec.lastSeen}</span>
            </div>
        </div>
    `).join('');
}

// ===== UTILITY FUNCTIONS =====
function toggleForm(formId) {
    const form = document.getElementById(formId);
    form.classList.toggle('hidden');
}

function showMessage(elementId, message, type) {
    const element = document.getElementById(elementId);
    const className = type === 'success' ? 'success-message' : 'error-message';
    element.innerHTML = `<div class="${className}">${escapeHtml(message)}</div>`;

    setTimeout(() => {
        element.innerHTML = '';
    }, 4000);
}

function generateId() {
    return '_' + Math.random().toString(36).substr(2, 9);
}

function escapeHtml(text) {
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, m => map[m]);
}

// Helper function to handle API calls with authentication
async function authenticatedFetch(url, options = {}) {
    const token = localStorage.getItem('adminToken');
    
    const defaultOptions = {
        headers: {
            'Authorization': `Bearer ${token}`,
            ...options.headers
        }
    };
    
    const response = await fetch(url, { ...options, ...defaultOptions });
    
    // Check for 401 Unauthorized (expired/invalid token)
    if (response.status === 401) {
        localStorage.removeItem('adminToken');
        localStorage.removeItem('adminUser');
        window.location.href = 'admin-login.html';
        return null; // Return null to indicate redirect happened
    }
    
    return response;
}

async function loadEvents() {
    try {
        console.log('🔍 Admin: Loading events...');
        const response = await authenticatedFetch(`${API_BASE_URL}/events`);
        if (!response) return; // Redirect happened
        
        console.log('🔍 Admin: Events response:', response);
        const result = await response.json();
        console.log('🔍 Admin: Events data:', result);

        if (result.success) {
            const events = result.data;
            console.log('🔍 Admin: Loaded events count:', events.length);
            
            // Display current/most recent event
            if (events.length > 0) {
                const currentEvent = events.find(e => e.status === 'open') || events[0];
                console.log('🔍 Admin: Current event found:', currentEvent);
                displayCurrentEvent(currentEvent);
            }

            // Display all events list
            displayEventsList(events);
            
            // Populate event select dropdowns
            populateEventSelects();
        } else {
            console.error('Events API returned error:', result);
        }
    } catch (error) {
        console.error('Frontend loadEvents error:', error);
    }
}

// Display events list in admin panel
function displayEventsList(events) {
    const listDiv = document.getElementById('eventsList');
    if (!listDiv) return;
    
    if (!events || events.length === 0) {
        listDiv.innerHTML = '<p class="empty-state">No events created yet</p>';
        return;
    }
    
    listDiv.innerHTML = events.map(event => {
        const statusBadge = event.status === 'winner_announced' ? '🎉 Winner Announced' :
                           event.status === 'open' ? '🎪 Event Open' :
                           event.status === 'closed' ? '🔒 Closed' : '📝 Draft';
        
        let actionButtons = '';
        if (event.status === 'draft') {
            actionButtons = `
                <button class="btn btn-small btn-success" onclick="openEvent('${event.id}')">Open Event</button>
                <button class="btn btn-small btn-danger" onclick="deleteEvent('${event.id}')">Delete</button>
            `;
        } else if (event.status === 'open') {
            actionButtons = `
                <button class="btn btn-small btn-warning" onclick="closeEventToDraft('${event.id}')">Close to Draft</button>
                <button class="btn btn-small btn-danger" onclick="closeEvent('${event.id}')">Close Event</button>
            `;
        } else if (event.status === 'closed') {
            actionButtons = `
                <button class="btn btn-small btn-primary" onclick="showWinnerSelect('${event.id}')">Announce Winner</button>
            `;
        } else if (event.status === 'winner_announced') {
            actionButtons = `
                <button class="btn btn-small btn-info" onclick="window.location.href='results.html'">View Results</button>
                <button class="btn btn-small btn-warning" onclick="reopenEvent('${event.id}')">Reopen Event</button>
                <button class="btn btn-small btn-danger" onclick="deleteEvent('${event.id}')">Delete</button>
            `;
        }
        
        return `
            <div class="list-item">
                <div class="item-header">
                    <h3>${escapeHtml(event.name)}</h3>
                    <span class="item-badge">${statusBadge}</span>
                </div>
                <div class="item-details">
                    <span><strong>Description:</strong> ${escapeHtml(event.description || 'No description')}</span>
                    <span><strong>Status:</strong> ${statusBadge}</span>
                    <span><strong>Created:</strong> ${new Date(event.created_at).toLocaleDateString()}</span>
                </div>
                <div class="item-actions">
                    ${actionButtons}
                </div>
            </div>
        `;
    }).join('');
}

// ===== SUPERADMIN: Pending Requests =====
async function loadPendingRequests() {
    const token = localStorage.getItem('adminToken');
    const container = document.getElementById('pendingRequestsContainer');
    if (!container) return;
    container.innerHTML = '<p class="empty-state">Loading...</p>';

    try {
        const response = await fetch(`${API_BASE_URL}/admin/pending-requests`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const result = await response.json();
        if (!result.success) {
            container.innerHTML = `<div class="message error">Error: ${result.message || 'Failed to load'}</div>`;
            console.error('Error loading pending requests:', result.error || result.message);
            return;
        }

        const requests = result.requests || [];
        if (requests.length === 0) {
            container.innerHTML = '<p class="empty-state">No pending requests</p>';
            return;
        }

        container.innerHTML = requests.map(r => `
            <div class="list-item">
                <div class="item-header">
                    <h3>${escapeHtml(r.full_name || r.fullName || '')}</h3>
                    <span class="item-badge">${escapeHtml(r.username)}</span>
                </div>
                <div class="item-details">
                    <span><strong>Email:</strong> ${escapeHtml(r.email)}</span>
                    <span><strong>Submitted:</strong> ${new Date(r.created_at || r.createdAt).toLocaleString()}</span>
                </div>
                <div class="item-actions">
                    <button class="btn btn-small btn-success" onclick="approveRequest('${r.id}')">Approve</button>
                    <button class="btn btn-small btn-danger" onclick="rejectRequest('${r.id}')">Reject</button>
                </div>
            </div>
        `).join('');

    } catch (err) {
        console.error('Error loading pending requests:', err);
        container.innerHTML = `<div class="message error">Error: ${err.message}</div>`;
    }
}

window.approveRequest = async function(requestId) {
    if (!confirm('Approve this admin request?')) return;
    const token = localStorage.getItem('adminToken');
    try {
        const res = await fetch(`${API_BASE_URL}/admin/approve`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ requestId, action: 'approve' })
        });
        const result = await res.json();
        if (result.success) {
            alert('User approved');
            loadPendingRequests();
        } else {
            alert(`Error: ${result.message || result.error}`);
        }
    } catch (err) {
        console.error('Error approving request:', err);
        alert(`Error: ${err.message}`);
    }
}

window.rejectRequest = async function(requestId) {
    if (!confirm('Reject this admin request?')) return;
    const token = localStorage.getItem('adminToken');
    try {
        const res = await fetch(`${API_BASE_URL}/admin/approve`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ requestId, action: 'reject' })
        });
        const result = await res.json();
        if (result.success) {
            alert('User rejected');
            loadPendingRequests();
        } else {
            alert(`Error: ${result.message || result.error}`);
        }
    } catch (err) {
        alert(`Error: ${err.message}`);
    }
}

function displayCurrentEvent(event) {
    const card = document.getElementById('currentEventCard');
    const actions = document.getElementById('eventActionButtons');
    
    // Force remove hidden class and make sure card is visible
    if (card) {
        card.classList.remove('hidden');
        card.style.display = 'block';
    }
    
    document.getElementById('currentEventName').textContent = event.name;
    document.getElementById('currentEventDescription').textContent = event.description || 'No description';
    
    const statusText = event.status === 'winner_announced' ? '🎉 Winner Announced' :
                       event.status === 'open' ? '🎪 Event Open' :
                       event.status === 'closed' ? '🔒 Closed' : '📝 Draft';
    
    document.getElementById('currentEventStatus').textContent = statusText;
    document.getElementById('currentEventStatus').className = `event-status-badge ${event.status}`;
    
    // Generate action buttons based on status
    if (actions) {
        actions.innerHTML = '';
        
        if (event.status === 'draft') {
            actions.innerHTML = `
                <button class="btn btn-success" onclick="openEvent('${event.id}')">
                    ✨ Open for Voting
                </button>
                <button class="btn btn-danger" onclick="deleteEvent('${event.id}')">
                    🗑️ Delete
                </button>
            `;
        } else if (event.status === 'open') {
            actions.innerHTML = `
                <button class="btn btn-warning" onclick="closeEventToDraft('${event.id}')">
                    📝 Close to Draft
                </button>
                <button class="btn btn-danger" onclick="closeEvent('${event.id}')">
                    🔒 Close Event
                </button>
            `;
        } else if (event.status === 'closed') {
            actions.innerHTML = `
                <button class="btn btn-primary" onclick="showWinnerSelect('${event.id}')">
                    🎯 Announce Winner
                </button>
            `;
        } else if (event.status === 'winner_announced') {
            actions.innerHTML = `
                <button class="btn btn-info" onclick="window.location.href='results.html'">
                    📊 View Results
                </button>
                <button class="btn btn-warning" onclick="reopenEvent('${event.id}')">
                    🔄 Reopen Event
                </button>
                <button class="btn btn-danger" onclick="deleteEvent('${event.id}')">
                    🗑️ Delete
                </button>
            `;
        }
    }
}

async function handleCreateEvent(e) {
    e.preventDefault();
    
    const token = localStorage.getItem('adminToken');
    const name = document.getElementById('eventName').value;
    const description = document.getElementById('eventDescription').value;
    
    const messageDiv = document.getElementById('eventMessage');
    
    try {
        const response = await fetch(`${API_BASE_URL}/events`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({
                name,
                description
            })
        });
        
        const result = await response.json();
        
        if (result.success) {
            messageDiv.innerHTML = `<div class="message ${result.data?.trophy_assignment?.issues?.length ? 'error' : 'success'}">✅ ${escapeHtml(result.message || 'Event created successfully')}</div>`;
            document.getElementById('eventForm').reset();
            setTimeout(() => toggleForm('event-form'), 1500);
            loadEvents();
            populateEventSelects();
        } else {
            messageDiv.innerHTML = `<div class="message error">❌ ${result.error}</div>`;
        }
    } catch (error) {
        messageDiv.innerHTML = `<div class="message error">❌ Error: ${error.message}</div>`;
    }
}

// Populate event select dropdowns in contender and vote forms
async function populateEventSelects() {
    const token = localStorage.getItem('adminToken');
    try {
        const response = await fetch(`${API_BASE_URL}/events`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const result = await response.json();
        
        if (result.success && result.data) {
            const events = result.data;
            const eventOptions = events.map(e =>
                `<option value="${escapeHtml(e.id)}" data-event-status="${escapeHtml(e.status || '')}" data-winner-id="${escapeHtml(e.winner_id || '')}">${escapeHtml(e.name)}</option>`
            ).join('');
            
            const contenderSelect = document.getElementById('contenderEventSelect');
            const voteSelect = document.getElementById('voteEventSelect');
            const voteSelectInline = document.getElementById('voteEventSelectInline');
            const pointSelect = document.getElementById('pointEventSelect');
            const awardPointSelect = document.getElementById('awardPointEventSelect');
            const analyticsSelect = document.getElementById('analyticsEventSelect');
            const contenderPosterSelect = document.getElementById('contenderPosterEventSelect');
            const editPointSelect = document.getElementById('editPointEventSelect');

            const replaceOptions = (select, placeholder) => {
                if (!select) return;
                const selectedValue = select.value;
                select.innerHTML = `<option value="">${placeholder}</option>${eventOptions}`;
                if (Array.from(select.options).some(option => option.value === selectedValue)) {
                    select.value = selectedValue;
                }
            };

            replaceOptions(contenderSelect, '-- Choose an event --');
            replaceOptions(voteSelect, '-- Choose an event --');
            replaceOptions(voteSelectInline, '-- Choose an event --');
            replaceOptions(pointSelect, '-- Choose an event --');
            replaceOptions(awardPointSelect, '-- Choose an event --');
            replaceOptions(analyticsSelect, '-- All Events --');
            replaceOptions(contenderPosterSelect, '-- Choose an event --');
            replaceOptions(editPointSelect, '-- Choose an event --');
            updateAnalyticsPosterAvailability();
            updateContenderPosterAvailability();
        }
    } catch (error) {
        console.error('Error populating event selects:', error);
    }
}

// Update vote table inputs based on selected count
function updateVoteTableInputs() {
    const count = document.getElementById('voteTableCount').value;
    const container = document.getElementById('voteTablePointsContainer');
    container.innerHTML = '';
    
    if (!count) return;
    
    for (let i = 1; i <= parseInt(count); i++) {
        const div = document.createElement('div');
        div.className = 'form-group';
        div.innerHTML = `
            <label for="voteTable${i}Points">Vote Table ${i} - Points Per Vote</label>
            <input type="number" id="voteTable${i}Points" min="1" value="1" required>
        `;
        container.appendChild(div);
    }
}

// Inline variant for Votes panel
function updateVoteTableInputsInline() {
    const count = document.getElementById('voteTableCountInline').value;
    const container = document.getElementById('voteTablePointsContainerInline');
    container.innerHTML = '';
    if (!count) return;
    for (let i = 1; i <= parseInt(count); i++) {
        const div = document.createElement('div');
        div.className = 'form-group';
        div.innerHTML = `
            <label for="voteTableInline${i}Points">Vote Table ${i} - Points Per Vote</label>
            <input type="number" id="voteTableInline${i}Points" min="1" value="1" required>
        `;
        container.appendChild(div);
    }
}

// Handle creating vote tables from inline Votes panel
async function handleCreateVoteTablesInline(e) {
    e.preventDefault();
    const token = localStorage.getItem('adminToken');
    const eventId = document.getElementById('voteEventSelectInline').value;
    const voteTableCount = parseInt(document.getElementById('voteTableCountInline').value);
    const messageDiv = document.getElementById('eventVoteMessageInline');
    if (!eventId) { showMessage('eventVoteMessageInline', 'Please select an event!', 'error'); return; }
    if (!voteTableCount) { showMessage('eventVoteMessageInline', 'Please select number of vote tables!', 'error'); return; }
    const voteTables = [];
    for (let i = 1; i <= voteTableCount; i++) {
        const points = parseInt(document.getElementById(`voteTableInline${i}Points`).value);
        voteTables.push({ tableNumber: i, pointsPerVote: points });
    }
    try {
        const response = await fetch(`${API_BASE_URL}/events/${eventId}/vote-tables`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ voteTables })
        });
        const result = await response.json();
        if (result.success) {
            messageDiv.innerHTML = '<div class="message success">✅ Vote tables created successfully!</div>';
            document.getElementById('eventVoteFormInline').reset();
            document.getElementById('voteTablePointsContainerInline').innerHTML = '';
            loadVoteTablesList();
            populateEventSelects();
        } else {
            messageDiv.innerHTML = `<div class="message error">❌ ${result.error || result.message}</div>`;
        }
    } catch (error) {
        messageDiv.innerHTML = `<div class="message error">❌ Error: ${error.message}</div>`;
    }
}

// Load vote tables for selected event into Votes panel
async function loadVoteTablesList() {
    const select = document.getElementById('voteEventSelectInline') || document.getElementById('voteEventSelect');
    const eventId = select?.value;
    const listDiv = document.getElementById('voteTablesList');
    const deleteBtn = document.getElementById('deleteSelectedEventBtn');
    if (!eventId) {
        listDiv.innerHTML = '<p class="empty-state">Select an event to view its vote tables</p>';
        deleteBtn.style.display = 'none';
        return;
    }
    try {
        const res = await fetch(`${API_BASE_URL}/events/${eventId}/vote-tables`);
        const result = await res.json();
        if (!result.success || !Array.isArray(result.data) || result.data.length === 0) {
            listDiv.innerHTML = '<p class="empty-state">No vote tables configured for this event</p>';
            deleteBtn.style.display = 'inline-block';
            return;
        }
        listDiv.innerHTML = result.data.map(v => `
            <div class="list-item">
                <div class="item-header">
                    <h3>Table ${v.table_number}</h3>
                    <span class="item-badge">${v.points_per_vote} pts</span>
                </div>
                <div class="item-actions">
                    <button class="btn btn-danger" onclick="deleteVoteTable('${v.id}', '${v.event_id}')">Delete Table</button>
                </div>
            </div>
        `).join('');
        deleteBtn.style.display = 'inline-block';
    } catch (err) {
        console.error('Error loading vote tables:', err);
        listDiv.innerHTML = `<div class="message error">Error: ${err.message}</div>`;
        deleteBtn.style.display = 'none';
    }
}

// Delete vote table
async function deleteVoteTable(tableId, eventId) {
    if (!confirm('Delete this vote table?')) return;
    const token = localStorage.getItem('adminToken');
    try {
        const res = await fetch(`${API_BASE_URL}/events/${eventId}/vote-tables/${tableId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const result = await res.json();
        if (result.success) {
            loadVoteTablesList();
        } else {
            alert('Error deleting vote table: ' + (result.error || result.message));
        }
    } catch (err) {
        alert('Error deleting vote table: ' + err.message);
    }
}

// Delete selected event from Votes panel
async function handleDeleteSelectedEventFromVotes() {
    const select = document.getElementById('voteEventSelectInline') || document.getElementById('voteEventSelect');
    const eventId = select?.value;
    if (!eventId) return alert('No event selected');
    if (!confirm('Delete this event and all its data? This cannot be undone.')) return;
    const token = localStorage.getItem('adminToken');
    try {
        const res = await fetch(`${API_BASE_URL}/events/${eventId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const result = await res.json();
        if (result.success) {
            alert('Event deleted');
            loadEvents();
            populateEventSelects();
            loadVoteTablesList();
        } else {
            alert('Error deleting event: ' + (result.error || result.message));
        }
    } catch (err) {
        alert('Error deleting event: ' + err.message);
    }
}

// Handle creating vote tables
async function handleCreateVoteTables(e) {
    e.preventDefault();
    
    const token = localStorage.getItem('adminToken');
    const eventId = document.getElementById('voteEventSelect').value;
    const voteTableCount = parseInt(document.getElementById('voteTableCount').value);
    
    if (!eventId) {
        showMessage('eventVoteMessage', 'Please select an event!', 'error');
        return;
    }
    
    if (!voteTableCount) {
        showMessage('eventVoteMessage', 'Please select number of vote tables!', 'error');
        return;
    }
    
    const voteTables = [];
    for (let i = 1; i <= voteTableCount; i++) {
        const points = parseInt(document.getElementById(`voteTable${i}Points`).value);
        voteTables.push({
            tableNumber: i,
            pointsPerVote: points
        });
    }
    
    const messageDiv = document.getElementById('eventVoteMessage');
    
    try {
        const response = await fetch(`${API_BASE_URL}/events/${eventId}/vote-tables`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ voteTables })
        });
        
        const result = await response.json();
        
        if (result.success) {
            messageDiv.innerHTML = '<div class="message success">✅ Vote tables created successfully!</div>';
            document.getElementById('eventVoteForm').reset();
            document.getElementById('voteTablePointsContainer').innerHTML = '';
            setTimeout(() => toggleForm('event-vote-form'), 1500);
            loadEvents();
            populateEventSelects();
        } else {
            messageDiv.innerHTML = `<div class="message error">❌ ${result.error || result.message}</div>`;
        }
    } catch (error) {
        messageDiv.innerHTML = `<div class="message error">❌ Error: ${error.message}</div>`;
    }
}

async function openEvent(eventId) {
    const token = localStorage.getItem('adminToken');
    
    try {
        const response = await fetch(`${API_BASE_URL}/events/${eventId}/open`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        const result = await response.json();
        
        if (result.success) {
            alert('✨ Event opened for voting!');
            loadEvents();
        } else {
            alert(`Error: ${result.error}`);
        }
    } catch (error) {
        alert(`Error: ${error.message}`);
    }
}

async function closeEventToDraft(eventId) {
    const token = localStorage.getItem('adminToken');
    
    if (!confirm('Close this event back to draft? Voting will stop and event will return to draft status.')) return;
    
    try {
        const response = await fetch(`${API_BASE_URL}/events/${eventId}/close-to-draft`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        const result = await response.json();
        
        if (result.success) {
            alert('📝 Event closed back to draft');
            loadEvents();
        } else {
            alert(`Error: ${result.error}`);
        }
    } catch (error) {
        alert(`Error: ${error.message}`);
    }
}

async function closeEvent(eventId) {
    const token = localStorage.getItem('adminToken');
    
    if (!confirm('Close this event? Voting will stop.')) return;
    
    try {
        const response = await fetch(`${API_BASE_URL}/events/${eventId}/close`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        const result = await response.json();
        
        if (result.success) {
            alert('🔒 Event closed');
            loadEvents();
        } else {
            alert(`Error: ${result.error}`);
        }
    } catch (error) {
        alert(`Error: ${error.message}`);
    }
}

async function deleteEvent(eventId) {
    if (!confirm('Delete this event? This will also delete all associated contenders, vote tables, and records. This cannot be undone.')) return;
    
    const token = localStorage.getItem('adminToken');
    
    try {
        const response = await fetch(`${API_BASE_URL}/events/${eventId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        const result = await response.json();
        
        if (result.success) {
            // Remove all contenders associated with this event from dashboardState
            dashboardState.contenders = dashboardState.contenders.filter(c => c.eventId !== eventId);
            localStorage.setItem('contenders', JSON.stringify(dashboardState.contenders));
            
            alert('Event and associated contenders deleted');
            updateDashboardStats();
            loadEvents();
            loadContendersList();
        } else {
            alert(`Error: ${result.error}`);
        }
    } catch (error) {
        alert(`Error: ${error.message}`);
    }
}

async function showWinnerSelect(eventId) {
    const token = localStorage.getItem('adminToken');
    
    try {
        // Show loading state
        const btn = document.querySelector(`[onclick="showWinnerSelect('${eventId}')"]`);
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '🔄 Calculating...';
        }
        
        // Fetch all contenders with their points
        const response = await fetch(`${API_BASE_URL}/events/${eventId}/contenders`);
        const result = await response.json();
        
        if (!result.success) {
            throw new Error(result.error || 'Failed to fetch contenders');
        }
        
        const contenders = result.data || [];
        if (contenders.length === 0) {
            throw new Error('No contenders found');
        }
        
        // Calculate winner based on total_points
        let winner = contenders[0];
        let maxPoints = winner.total_points || 0;
        
        for (const contender of contenders) {
            const totalPoints = contender.total_points || 0;
            if (totalPoints > maxPoints) {
                maxPoints = totalPoints;
                winner = contender;
            }
        }
        
        // Show custom winner confirmation modal
        showWinnerConfirmationModal(winner, maxPoints, eventId);
        
    } catch (error) {
        alert(`Error calculating winner: ${error.message}`);
    } finally {
        // Restore button state
        const btn = document.querySelector(`[onclick="showWinnerSelect('${eventId}')"]`);
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '🎯 Announce Winner';
        }
    }
}

// Show custom winner confirmation modal
function showWinnerConfirmationModal(winner, maxPoints, eventId) {
    // Create modal overlay
    const modalOverlay = document.createElement('div');
    modalOverlay.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: rgba(0,0,0,0.7);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 10000;
        animation: fadeIn 0.3s ease-out;
    `;
    
    // Create modal content
    const modalContent = document.createElement('div');
    modalContent.style.cssText = `
        background: white;
        border-radius: 20px;
        padding: 40px;
        max-width: 500px;
        width: 90%;
        box-shadow: 0 20px 60px rgba(0,0,0,0.3);
        animation: slideInUp 0.5s ease-out;
        text-align: center;
    `;
    
    modalContent.innerHTML = `
        <div style="margin-bottom: 30px;">
            <div style="font-size: 60px; margin-bottom: 20px; animation: crownFloat 2s ease-in-out infinite;">🏆</div>
            <h2 style="color: #667eea; margin-bottom: 20px; font-size: 28px;">WINNER CALCULATION</h2>
        </div>
        
        <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 25px; border-radius: 15px; margin-bottom: 30px;">
            <div style="font-size: 24px; font-weight: bold; margin-bottom: 15px;">${escapeHtml(winner.name)}</div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 15px;">
                <div>
                    <div style="font-size: 12px; opacity: 0.8; margin-bottom: 5px;">CLASS</div>
                    <div style="font-size: 16px; font-weight: 600;">${escapeHtml(winner.class || 'N/A')}</div>
                </div>
                <div>
                    <div style="font-size: 12px; opacity: 0.8; margin-bottom: 5px;">COUNTRY</div>
                    <div style="font-size: 16px; font-weight: 600;">${escapeHtml(winner.country || 'N/A')}</div>
                </div>
            </div>
            <div style="text-align: center;">
                <div style="font-size: 14px; opacity: 0.8; margin-bottom: 5px;">TOTAL POINTS</div>
                <div style="font-size: 32px; font-weight: bold; color: #FFD700;">${maxPoints}</div>
            </div>
        </div>
        
        <div style="display: flex; gap: 15px; justify-content: center;">
            <button id="confirmWinnerBtn" style="
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                color: white;
                border: none;
                padding: 15px 30px;
                border-radius: 10px;
                cursor: pointer;
                font-size: 16px;
                font-weight: 600;
                transition: all 0.3s ease;
                box-shadow: 0 5px 15px rgba(102, 126, 234, 0.3);
            " onmouseover="this.style.transform='scale(1.05)'" onmouseout="this.style.transform='scale(1)'">
                🎉 Announce Winner
            </button>
            <button id="cancelWinnerBtn" style="
                background: #f8f9fa;
                color: #666;
                border: 2px solid #e9ecef;
                padding: 15px 30px;
                border-radius: 10px;
                cursor: pointer;
                font-size: 16px;
                font-weight: 600;
                transition: all 0.3s ease;
            " onmouseover="this.style.background='#e9ecef'" onmouseout="this.style.background='#f8f9fa'">
                Cancel
            </button>
        </div>
    `;
    
    modalOverlay.appendChild(modalContent);
    document.body.appendChild(modalOverlay);
    
    // Add event listeners
    document.getElementById('confirmWinnerBtn').addEventListener('click', async () => {
        modalOverlay.remove();
        await announceWinner(eventId, winner.id);
    });
    
    document.getElementById('cancelWinnerBtn').addEventListener('click', () => {
        modalOverlay.remove();
    });
    
    // Close on overlay click
    modalOverlay.addEventListener('click', (e) => {
        if (e.target === modalOverlay) {
            modalOverlay.remove();
        }
    });
}

async function announceWinner(eventId, winnerId) {
    const token = localStorage.getItem('adminToken');
    
    try {
        const response = await fetch(`${API_BASE_URL}/events/${eventId}/winner`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ winnerId })
        });
        
        const result = await response.json();
        
        if (result.success) {
            alert('🎉 Winner announced!');
            loadEvents();
            await populateEventSelects();
        } else {
            alert(`Error: ${result.error}`);
        }
    } catch (error) {
        alert(`Error: ${error.message}`);
    }
}

// ===== POINT TABLES & AWARD POINTS =====
// Create a new point table
async function handleCreatePointTable(e) {
    e.preventDefault();
    const token = localStorage.getItem('adminToken');
    const eventId = document.getElementById('pointEventSelect').value;
    const title = document.getElementById('pointTableTitle').value;
    const defaultPoints = parseFloat(document.getElementById('pointTableDefaultPoints').value) || 0;
    const msg = document.getElementById('pointTableMessage');

    if (!eventId || !title.trim()) {
        msg.innerHTML = '<div class="message error">Please fill all required fields</div>';
        return;
    }

    try {
        const res = await fetch(`${API_BASE_URL}/events/${eventId}/point-tables`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ title, defaultPoints })
        });
        const result = await res.json();
        if (result.success) {
            msg.innerHTML = '<div class="message success">✅ Point table created!</div>';
            document.getElementById('pointTableForm').reset();
            setTimeout(() => { msg.innerHTML = ''; }, 2000);
            loadPointTables();
        } else {
            msg.innerHTML = `<div class="message error">❌ ${result.error || result.message}</div>`;
        }
    } catch (err) {
        msg.innerHTML = `<div class="message error">❌ Error: ${err.message}</div>`;
    }
}

// Load and display point tables for selected event
async function loadPointTables() {
    const eventId = document.getElementById('pointEventSelect').value;
    const list = document.getElementById('pointTablesList');
    if (!eventId) {
        list.innerHTML = '<p class="empty-state">Select an event to view its point tables</p>';
        return;
    }

    try {
        const res = await fetch(`${API_BASE_URL}/events/${eventId}/point-tables`);
        const result = await res.json();
        if (!result.success || !Array.isArray(result.data) || result.data.length === 0) {
            list.innerHTML = '<p class="empty-state">No point tables created for this event</p>';
            return;
        }

        // Render as a polished table card
        list.innerHTML = `
            <div class="table-card">
                <div class="table-responsive">
                    <table class="ranking-table">
                        <thead>
                            <tr>
                                <th>Title</th>
                                <th style="text-align:right;">Default Points</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${result.data.map(pt => `
                                <tr>
                                    <td><strong>${escapeHtml(pt.title)}</strong></td>
                                    <td style="text-align:right;">${formatNumber(pt.default_points)}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    } catch (err) {
        list.innerHTML = `<div class="message error">Error: ${err.message}</div>`;
    }
}

// Load contenders and point tables for award points section
async function loadContendersForPoints() {
    const eventId = document.getElementById('awardPointEventSelect').value;
    const contenderSelect = document.getElementById('awardPointContenderSelect');
    const pointTableSelect = document.getElementById('awardPointTableSelect');
    const list = document.getElementById('contendersPointsList');

    if (!eventId) {
        contenderSelect.innerHTML = '<option value="">-- Choose a contender --</option>';
        pointTableSelect.innerHTML = '<option value="">-- Choose a point table --</option>';
        list.innerHTML = '<p class="empty-state">Select an event</p>';
        return;
    }

    try {
        // Load contenders
        const cRes = await fetch(`${API_BASE_URL}/events/${eventId}/contenders`);
        const cResult = await cRes.json();
        if (cResult.success && Array.isArray(cResult.data)) {
            const options = cResult.data.map(c => `<option value="${c.id}">${escapeHtml(c.name)} (${c.total_points||0} pts)</option>`).join('');
            contenderSelect.innerHTML = '<option value="">-- Choose a contender --</option>' + options;
            // Render contenders as table
            list.innerHTML = `
                <div class="table-card">
                    <div class="table-responsive">
                        <table class="ranking-table">
                            <thead>
                                <tr>
                                    <th>Contender</th>
                                    <th>Class</th>
                                    <th style="text-align:center;">Total Points</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${cResult.data.map(c => `
                                    <tr>
                                        <td><strong>${escapeHtml(c.name)}</strong><br><small class="muted">${escapeHtml(c.description||'')}</small></td>
                                        <td>${escapeHtml(c.class || 'N/A')}</td>
                                        <td style="text-align:center; font-weight:bold; color:#2ecc71;">${formatNumber(c.total_points || 0)}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
        }

        // Load point tables
        const ptRes = await fetch(`${API_BASE_URL}/events/${eventId}/point-tables`);
        const ptResult = await ptRes.json();
        if (ptResult.success && Array.isArray(ptResult.data)) {
            const options = ptResult.data.map(pt => `<option value="${pt.id}">${escapeHtml(pt.title)}</option>`).join('');
            pointTableSelect.innerHTML = '<option value="">-- Choose a point table --</option>' + options;
            // If a point table is already selected (e.g. returning from another action), filter contenders
            if (pointTableSelect.value) {
                // give the DOM a tick to update then filter
                setTimeout(() => filterContendersByPointTable(), 0);
            }
        }
    } catch (err) {
        console.error('Error loading contenders/point tables:', err);
    }
}

// Load point tables for award section when event changes
async function loadPointTablesForAward() {
    const eventId = document.getElementById('awardPointEventSelect').value;
    const ptSelect = document.getElementById('awardPointTableSelect');
    if (!eventId) {
        ptSelect.innerHTML = '<option value="">-- Choose a point table --</option>';
        dashboardState.pointTableValues = {};
        calculateTotalPoints();
        return;
    }

    try {
        const res = await fetch(`${API_BASE_URL}/events/${eventId}/point-tables`);
        const result = await res.json();
        if (result.success && Array.isArray(result.data)) {
            // Store default_points for each point table
            dashboardState.pointTableValues = {};
            for (const pt of result.data) {
                dashboardState.pointTableValues[pt.id] = pt.default_points || 1;
            }
            
            const options = result.data.map(pt => `<option value="${pt.id}">${escapeHtml(pt.title)} (${pt.default_points || 1} pts)</option>`).join('');
            ptSelect.innerHTML = '<option value="">-- Choose a point table --</option>' + options;
            loadContendersForPoints();
            calculateTotalPoints();
        }
    } catch (err) {
        console.error('Error loading point tables:', err);
    }
}

// Calculate and display total points (multiplier × table default_points)
function calculateTotalPoints() {
    const pointTableId = document.getElementById('awardPointTableSelect')?.value;
    const multiplier = parseFloat(document.getElementById('awardPointAmount')?.value) || 1;
    
    const defaultPoints = dashboardState.pointTableValues[pointTableId] || 0;
    const total = defaultPoints * multiplier;
    
    // Update display
    const ptValueEl = document.getElementById('pointTableValue');
    const multiplierEl = document.getElementById('multiplierValue');
    const totalEl = document.getElementById('totalPointsDisplay');
    
    if (ptValueEl) ptValueEl.textContent = defaultPoints > 0 ? formatNumber(defaultPoints) : '-';
    if (multiplierEl) multiplierEl.textContent = formatNumber(multiplier);
    if (totalEl) totalEl.textContent = defaultPoints > 0 ? formatNumber(total) : '-';
}

function formatNumber(n) {
    if (n === null || n === undefined || Number.isNaN(n)) return '-';
    const num = Number(n);
    if (!Number.isFinite(num)) return '-';
    if (Number.isInteger(num)) return num.toString();
    // Show up to 4 decimals but trim trailing zeros
    return num.toFixed(4).replace(/\.0+$|(?:(\.[0-9]*?)0+$)/, '$1');
}

let pointRankingRequestId = 0;

function updateAnalyticsPosterAvailability(preserveStatus = false) {
    updatePosterAvailability(
        'analyticsEventSelect',
        'analyticsPosterStatus',
        'downloadSeasonPosterBtn',
        'downloadAiSeasonPosterBtn',
        'downloadWinnerPosterBtn',
        preserveStatus
    );
}

function updateContenderPosterAvailability(preserveStatus = false) {
    updatePosterAvailability(
        'contenderPosterEventSelect',
        'contenderPosterStatus',
        'downloadContenderSeasonPosterBtn',
        'downloadContenderAiSeasonPosterBtn',
        'downloadContenderWinnerPosterBtn',
        preserveStatus
    );
}

function updatePosterAvailability(selectId, statusId, seasonButtonId, aiSeasonButtonId, winnerButtonId, preserveStatus) {
    const eventSelect = document.getElementById(selectId);
    const status = document.getElementById(statusId);
    const seasonButton = document.getElementById(seasonButtonId);
    const aiSeasonButton = document.getElementById(aiSeasonButtonId);
    const winnerButton = document.getElementById(winnerButtonId);
    if (!eventSelect || !seasonButton || !aiSeasonButton || !winnerButton) return;

    const selectedOption = eventSelect.selectedOptions[0];
    const eventId = eventSelect.value;
    const token = localStorage.getItem('adminToken');
    const winnerAnnounced = selectedOption?.dataset.eventStatus === 'winner_announced' &&
        Boolean(selectedOption.dataset.winnerId);

    seasonButton.disabled = !eventId || !token;
    aiSeasonButton.disabled = !eventId || !token;
    winnerButton.hidden = !eventId || !winnerAnnounced;
    winnerButton.style.display = winnerButton.hidden ? 'none' : '';
    winnerButton.disabled = !eventId || !winnerAnnounced || !token;

    if (preserveStatus || !status) return;
    if (!eventId) {
        status.textContent = 'Select one event to download its poster.';
        return;
    }
    status.textContent = !token
        ? 'Admin sign-in is required to download posters.'
        : winnerAnnounced
            ? 'The official winner has been announced. Download the winner-only poster or original contender photo.'
            : 'The winner announcement poster will be available after an official winner is announced.';
}

async function downloadAnalyticsPoster(type, mode) {
    await downloadAdminPoster(
        'analyticsEventSelect',
        'analyticsPosterStatus',
        ['downloadSeasonPosterBtn', 'downloadAiSeasonPosterBtn', 'downloadWinnerPosterBtn'],
        type,
        mode,
        updateAnalyticsPosterAvailability
    );
}

async function downloadContenderPoster(type, mode) {
    await downloadAdminPoster(
        'contenderPosterEventSelect',
        'contenderPosterStatus',
        ['downloadContenderSeasonPosterBtn', 'downloadContenderAiSeasonPosterBtn', 'downloadContenderWinnerPosterBtn'],
        type,
        mode,
        updateContenderPosterAvailability
    );
}

async function downloadAdminPoster(selectId, statusId, buttonIds, type, mode, refreshAvailability) {
    const eventId = document.getElementById(selectId)?.value;
    const status = document.getElementById(statusId);
    const posterButtons = buttonIds.map(id => document.getElementById(id)).filter(Boolean);
    if (!eventId || !window.ContenderPoster) {
        if (status) status.textContent = 'Choose an event before downloading its poster.';
        return;
    }

    posterButtons.forEach(posterButton => { posterButton.disabled = true; });
    if (status) status.textContent = type === 'winner'
        ? 'Preparing the announced winner’s poster…'
        : 'Preparing the season poster…';
    try {
        if (type === 'winner') {
            await window.ContenderPoster.openWinnerPosterWorkflow(eventId);
        } else {
            await window.ContenderPoster.downloadEventPoster({
                eventId,
                type,
                mode,
                statusElement: status
            });
        }
    } catch (error) {
        console.error('Error creating admin event poster:', error);
        if (status) status.textContent = error.message || 'Could not create the poster.';
    } finally {
        refreshAvailability(true);
    }
}

// Load and display point ranking in Analytics
async function loadPointRanking() {
    const eventId = document.getElementById('analyticsEventSelect').value;
    const rankingBody = document.getElementById('pointRankingBody');
    const requestId = ++pointRankingRequestId;
    rankingBody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:20px; color:#999;">Loading...</td></tr>';

    try {
        const token = localStorage.getItem('adminToken');
        
        // Get events to fetch contenders from
        let eventsToCheck = [];
        if (eventId) {
            const selectedEvent = document.getElementById('analyticsEventSelect').selectedOptions[0];
            eventsToCheck = [{ id: eventId, name: selectedEvent ? selectedEvent.textContent : '' }];
        } else {
            // Get all events
            const eventsRes = await fetch(`${API_BASE_URL}/events`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!eventsRes.ok) throw new Error('Unable to load events for analytics');
            const eventsResult = await eventsRes.json();
            if (!eventsResult.success || !Array.isArray(eventsResult.data)) {
                throw new Error(eventsResult.error || 'Invalid events response');
            }
            eventsToCheck = eventsResult.data.map(e => ({ id: e.id, name: e.name }));
        }

        if (eventsToCheck.length === 0) {
            if (requestId !== pointRankingRequestId) return;
            rankingBody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:20px; color:#999;">No events found</td></tr>';
            populateTopContenders([]);
            return;
        }

        const eventResults = await Promise.all(eventsToCheck.map(async event => {
            const response = await fetch(`${API_BASE_URL}/events/${encodeURIComponent(event.id)}/contender-points-breakdown`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!response.ok) throw new Error(`Unable to load points for ${event.name || 'selected event'}`);
            const result = await response.json();
            if (!result.success || !Array.isArray(result.data)) {
                throw new Error(result.error || `Invalid points response for ${event.name || 'selected event'}`);
            }
            return result.data
                .filter(contender => contender.event_id === event.id)
                .map(contender => ({
                    ...contender,
                    event_name: event.name,
                    pointsByTable: contender.points_breakdown || []
                }));
        }));

        if (requestId !== pointRankingRequestId) return;
        const contendersWithBreakdown = eventResults.flat();
        if (contendersWithBreakdown.length === 0) {
            rankingBody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:20px; color:#999;">No contenders found</td></tr>';
            populateTopContenders([]);
            return;
        }

        contendersWithBreakdown.sort((a, b) =>
            (b.total_points || 0) - (a.total_points || 0) ||
            String(a.name || '').localeCompare(String(b.name || ''))
        );

        rankingBody.innerHTML = contendersWithBreakdown.map((contender, index) => `
            <tr style="${index % 2 === 0 ? 'background-color:#f9f9f9;' : ''}">
                <td style="padding:10px; border-bottom: 1px solid #ddd; font-weight:bold; font-size:18px;">#${index + 1}</td>
                <td style="padding:10px; border-bottom: 1px solid #ddd;">
                    <strong>${escapeHtml(contender.name || 'N/A')}</strong>
                    <br><small style="color:#666;">${escapeHtml(contender.class || '')} ${escapeHtml(contender.country || '')}</small>
                    ${!eventId ? `<br><small style="color:#666;">${escapeHtml(contender.event_name || '')}</small>` : ''}
                </td>
                <td style="padding:10px; border-bottom: 1px solid #ddd; text-align:center; font-size:20px; font-weight:bold; color:#2ecc71;">
                    ${contender.total_points || 0}
                </td>
                <td style="padding:10px; border-bottom: 1px solid #ddd; font-size:12px;">
                    ${contender.pointsByTable.length > 0
                        ? contender.pointsByTable.map(pt => `<span style="display:inline-block; margin-right:5px; margin-bottom:3px; background:#e0e0e0; padding:3px 6px; border-radius:3px;">${pt.points || 0} pts (${escapeHtml(pt.title || 'Unknown')}${pt.count > 1 ? ` ×${pt.count}` : ''})</span>`).join('')
                        : '<em style="color:#999;">No point records</em>'
                    }
                </td>
            </tr>
        `).join('');

        // Populate Top Contenders section (show top 5)
        populateTopContenders(contendersWithBreakdown.slice(0, 5));

    } catch (err) {
        if (requestId !== pointRankingRequestId) return;
        console.error('Error loading point ranking:', err);
        rankingBody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:20px; color:#d32f2f;">Error: ${escapeHtml(err.message)}</td></tr>`;
        populateTopContenders([]);
    }
}

// Populate Top Contenders section
function populateTopContenders(topContenders) {
    const topContendersDiv = document.getElementById('topContenders');
    
    if (!topContenders || topContenders.length === 0) {
        topContendersDiv.innerHTML = '<p style="text-align:center; color:#999; padding:20px;">No contenders with points found</p>';
        return;
    }

    const topContendersHTML = topContenders.map((contender, index) => {
        const totalPoints = contender.total_points || 0;
        const pointsBreakdown = contender.pointsByTable || [];
        
        return `
            <div class="top-contender-card" style="
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                color: white;
                padding: 20px;
                margin: 10px 0;
                border-radius: 12px;
                box-shadow: 0 4px 15px rgba(0,0,0,0.1);
                display: flex;
                align-items: center;
                gap: 20px;
                transition: transform 0.3s ease, box-shadow 0.3s ease;
            " onmouseover="this.style.transform='translateY(-5px)'; this.style.boxShadow='0 8px 25px rgba(0,0,0,0.2)'" 
               onmouseout="this.style.transform='translateY(0)'; this.style.boxShadow='0 4px 15px rgba(0,0,0,0.1)'">
                
                <div style="
                    font-size: 36px;
                    font-weight: bold;
                    min-width: 60px;
                    text-align: center;
                    opacity: 0.9;
                ">
                    #${index + 1}
                </div>
                
                <div style="flex: 1;">
                    <h4 style="margin: 0 0 8px 0; font-size: 20px; font-weight: 600;">
                        ${escapeHtml(contender.name || 'N/A')}
                    </h4>
                    <p style="margin: 0 0 10px 0; opacity: 0.9; font-size: 14px;">
                        ${escapeHtml(contender.class || '')} ${escapeHtml(contender.country || '')}
                    </p>
                    ${!document.getElementById('analyticsEventSelect').value ? `<p style="margin: 0 0 10px; opacity: 0.9; font-size: 13px;">${escapeHtml(contender.event_name || '')}</p>` : ''}
                    <div style="display: flex; flex-wrap: wrap; gap: 5px;">
                        ${pointsBreakdown.map(pt => `
                            <span style="
                                background: rgba(255,255,255,0.2);
                                padding: 4px 8px;
                                border-radius: 12px;
                                font-size: 12px;
                                font-weight: 500;
                            ">
                                ${pt.points || 0} pts (${escapeHtml(pt.title || 'Unknown')})
                            </span>
                        `).join('')}
                    </div>
                </div>
                
                <div style="
                    text-align: center;
                    background: rgba(255,255,255,0.2);
                    padding: 15px 20px;
                    border-radius: 8px;
                    min-width: 100px;
                ">
                    <div style="font-size: 24px; font-weight: bold; margin-bottom: 5px;">
                        ${totalPoints}
                    </div>
                    <div style="font-size: 12px; opacity: 0.9;">
                        TOTAL POINTS
                    </div>
                </div>
            </div>
        `;
    }).join('');

    topContendersDiv.innerHTML = topContendersHTML;
}


async function filterAvailablePointTables() {
    const eventId = document.getElementById('awardPointEventSelect').value;
    const contenderId = document.getElementById('awardPointContenderSelect').value;
    const ptSelect = document.getElementById('awardPointTableSelect');

    if (!eventId || !contenderId) {
        ptSelect.innerHTML = '<option value="">-- Choose a point table --</option>';
        return;
    }

    try {
        // Only fetch awarded records for this contender. Do NOT re-write the entire point-table select,
        // instead disable already-awarded options so we preserve the current selection.
        const recordsRes = await fetch(`${API_BASE_URL}/events/${eventId}/contenders/${contenderId}/point-records`, {
            headers: { Authorization: `Bearer ${localStorage.getItem('adminToken')}` }
        });
        if (!recordsRes.ok) throw new Error('Unable to load point records for this contender.');
        const recordsResult = await recordsRes.json();
        if (!recordsResult.success || !Array.isArray(recordsResult.data)) {
            throw new Error(recordsResult.error || 'Invalid point-records response.');
        }
        console.debug('filterAvailablePointTables: awarded records', recordsResult);
        const awardedRecords = recordsResult.data;
        const awardedPointTableIds = awardedRecords.map(r => r.point_table_id);

        // Preserve existing options and disable those already awarded
        const opts = Array.from(ptSelect.options);
        let anyAvailable = false;
        for (const opt of opts) {
            if (!opt.value) continue; // skip placeholder
            if (awardedPointTableIds.includes(opt.value)) {
                opt.disabled = true;
                if (!/\(awarded\)$/.test(opt.text)) opt.text = opt.text + ' (awarded)';
            } else {
                opt.disabled = false;
                opt.text = opt.text.replace(/ \(awarded\)$/, '');
                anyAvailable = true;
            }
        }

        if (!anyAvailable) {
            // keep the options but select placeholder to indicate none available
            ptSelect.selectedIndex = 0;
            if (!ptSelect.options[0]) ptSelect.innerHTML = '<option value="">✓ All point tables already awarded</option>';
        }
    } catch (err) {
        console.error('Error filtering available point tables:', err);
        ptSelect.innerHTML = '<option value="">-- Error loading --</option>';
    }
}

// Award points to a contender
async function handleAwardPoints(e) {
    e.preventDefault();
    const token = localStorage.getItem('adminToken');
    const eventId = document.getElementById('awardPointEventSelect').value;
    const contenderId = document.getElementById('awardPointContenderSelect').value;
    const pointTableId = document.getElementById('awardPointTableSelect').value;
    const multiplier = parseFloat(document.getElementById('awardPointAmount').value) || 1;
    const msg = document.getElementById('awardPointsMessage');

    if (!eventId || !contenderId || !pointTableId || multiplier < 1) {
        msg.innerHTML = '<div class="message error">Please fill all fields</div>';
        return;
    }

    // Calculate actual points: default_points × multiplier
    const defaultPoints = dashboardState.pointTableValues[pointTableId] || 1;
    const totalPoints = defaultPoints * multiplier;

    try {
        const res = await fetch(`${API_BASE_URL}/events/${eventId}/contenders/${contenderId}/points`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ pointTableId, points: totalPoints })
        });
        const result = await res.json();
            if (result.success) {
                msg.innerHTML = `<div class="message success">✅ ${formatNumber(totalPoints)} points awarded! (${formatNumber(defaultPoints)} × ${formatNumber(multiplier)})</div>`;
                document.getElementById('awardPointsFormElement').reset();
                setTimeout(() => { msg.innerHTML = ''; }, 2000);
                // reload lists and re-run filtering so the awarded contender is removed
                await loadContendersForPoints();
                calculateTotalPoints();
                filterContendersByPointTable();
        } else {
            msg.innerHTML = `<div class="message error">❌ ${result.error || result.message}</div>`;
        }
    } catch (err) {
        msg.innerHTML = `<div class="message error">❌ Error: ${err.message}</div>`;
    }
}

// Filter contenders based on selected point table (exclude those already awarded)
async function filterContendersByPointTable() {
    const eventId = document.getElementById('awardPointEventSelect').value;
    const pointTableId = document.getElementById('awardPointTableSelect').value;
    const contenderSelect = document.getElementById('awardPointContenderSelect');

    if (!eventId || !pointTableId) {
        contenderSelect.innerHTML = '<option value="">-- Choose a contender --</option>';
        return;
    }

    try {
        // Fetch all contenders
        const contRes = await fetch(`${API_BASE_URL}/events/${eventId}/contenders`);
        const contResult = await contRes.json();
        console.debug('filterContendersByPointTable: all contenders', contResult);
        const allContenders = (contResult.success && Array.isArray(contResult.data)) ? contResult.data : [];

        // Fetch all awards for this point table
        const awardsRes = await fetch(`${API_BASE_URL}/events/${eventId}/point-table/${pointTableId}/awards`, {
            headers: { Authorization: `Bearer ${localStorage.getItem('adminToken')}` }
        });
        if (!awardsRes.ok) throw new Error('Unable to load point-table awards.');
        const awardsResult = await awardsRes.json();
        if (!awardsResult.success || !Array.isArray(awardsResult.data)) {
            throw new Error(awardsResult.error || 'Invalid point-table awards response.');
        }
        console.debug('filterContendersByPointTable: awards for table', awardsResult);
        const existingAwards = awardsResult.data;
        const awardedContenderIds = existingAwards.map(a => a.contender_id);

        // Filter contenders to exclude those already awarded
        const availableContenders = allContenders.filter(c => !awardedContenderIds.includes(c.id));

        if (availableContenders.length === 0) {
            contenderSelect.innerHTML = '<option value="">✓ All contenders already awarded this point table</option>';
        } else {
            const options = availableContenders.map(c => `<option value="${c.id}">${escapeHtml(c.name || 'N/A')}</option>`).join('');
            contenderSelect.innerHTML = '<option value="">-- Choose a contender --</option>' + options;
        }
    } catch (err) {
        console.error('Error filtering contenders by point table:', err);
        contenderSelect.innerHTML = `<option value="">Error loading awards: ${escapeHtml(err.message)}</option>`;
    }
}

// Load point tables for edit section
async function loadPointTablesForEditSelect() {
    const eventId = document.getElementById('editPointEventSelect').value;
    const ptSelect = document.getElementById('editPointTableSelect');
    if (!eventId) {
        ptSelect.innerHTML = '<option value="">-- All Point Tables --</option>';
        return;
    }

    try {
        const res = await fetch(`${API_BASE_URL}/events/${eventId}/point-tables`);
        const result = await res.json();
        if (result.success && Array.isArray(result.data)) {
            const options = result.data.map(pt => `<option value="${pt.id}">${escapeHtml(pt.title)}</option>`).join('');
            ptSelect.innerHTML = '<option value="">-- All Point Tables --</option>' + options;
        }
    } catch (err) {
        console.error('Error loading point tables for edit:', err);
    }
}

// Load point awards for editing/deleting
async function loadPointAwardsForEdit() {
    const eventId = document.getElementById('editPointEventSelect').value;
    const pointTableId = document.getElementById('editPointTableSelect').value;
    const container = document.getElementById('pointAwardsListForEdit');

    if (!eventId) {
        container.innerHTML = '<p class="empty-state">Select an event to view awards</p>';
        return;
    }

    container.innerHTML = '<p class="empty-state">Loading...</p>';

    try {
        // Fetch all point tables if no specific table selected
        let pointTables = [];
        if (!pointTableId) {
            const ptRes = await fetch(`${API_BASE_URL}/events/${eventId}/point-tables`);
            const ptResult = await ptRes.json();
            pointTables = (ptResult.success && Array.isArray(ptResult.data)) ? ptResult.data : [];
        }

        // Fetch all contenders
        const contRes = await fetch(`${API_BASE_URL}/events/${eventId}/contenders`);
        const contResult = await contRes.json();
        const contenders = (contResult.success && Array.isArray(contResult.data)) ? contResult.data : [];
        const contenderMap = {};
        for (const c of contenders) {
            contenderMap[c.id] = c;
        }

        // Fetch awards (for all tables or specific table)
        let allAwards = [];
        if (pointTableId) {
            const awardsRes = await fetch(`${API_BASE_URL}/events/${eventId}/point-table/${pointTableId}/awards`, {
                headers: { Authorization: `Bearer ${localStorage.getItem('adminToken')}` }
            });
            if (!awardsRes.ok) throw new Error('Unable to load point-table awards.');
            const awardsResult = await awardsRes.json();
            if (!awardsResult.success || !Array.isArray(awardsResult.data)) {
                throw new Error(awardsResult.error || 'Invalid point-table awards response.');
            }
            allAwards = awardsResult.data;
        } else {
            // Get awards from all point tables
            for (const pt of pointTables) {
                try {
                    const awardsRes = await fetch(`${API_BASE_URL}/events/${eventId}/point-table/${pt.id}/awards`, {
                        headers: { Authorization: `Bearer ${localStorage.getItem('adminToken')}` }
                    });
                    const awardsResult = await awardsRes.json();
                    if (!awardsRes.ok || !awardsResult.success || !Array.isArray(awardsResult.data)) {
                        throw new Error(awardsResult.error || `Unable to load awards for ${pt.title}.`);
                    }
                    allAwards = allAwards.concat(awardsResult.data.map(a => ({ ...a, point_table_title: pt.title })));
                } catch (err) {
                    console.error('Error fetching awards for point table:', err);
                    throw err;
                }
            }
        }

        if (allAwards.length === 0) {
            container.innerHTML = '<p class="empty-state">No point awards found</p>';
            return;
        }

        // Group by contender
        const awardsByContender = {};
        for (const award of allAwards) {
            const contenderId = award.contender_id;
            if (!awardsByContender[contenderId]) {
                awardsByContender[contenderId] = [];
            }
            awardsByContender[contenderId].push(award);
        }

        // Render awards as a table grouped by contender
        let rows = '';
        for (const [contenderId, awards] of Object.entries(awardsByContender)) {
            const contender = contenderMap[contenderId];
            if (!contender) continue;

            for (const award of awards) {
                rows += `
                    <tr>
                        <td>${escapeHtml(contender.name || 'N/A')}</td>
                        <td>${escapeHtml(award.point_table_title || 'Unknown')}</td>
                        <td style="text-align:center; color:#2ecc71; font-weight:bold;">${formatNumber(award.points_awarded)}</td>
                        <td style="text-align:right;">
                            ${award.hall_of_fame_entry_id
                                ? '<span class="item-badge">Managed by Hall of Fame</span>'
                                : `<div class="row-actions">
                                    <button class="btn btn-small btn-warning" onclick="editPointRecord('${award.id}', ${award.points_awarded}, '${award.point_table_title}', '${contenderId}', '${eventId}')">Edit</button>
                                    <button class="btn btn-small btn-danger" onclick="deletePointRecord('${award.id}', '${contenderId}', '${eventId}')">Delete</button>
                                </div>`}
                        </td>
                    </tr>
                `;
            }
        }

        container.innerHTML = `
            <div class="table-card">
                <div class="table-responsive">
                    <table class="ranking-table">
                        <thead>
                            <tr>
                                <th>Contender</th>
                                <th>Point Table</th>
                                <th style="text-align:center;">Points</th>
                                <th style="text-align:right;">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rows}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    } catch (err) {
        console.error('Error loading point awards:', err);
        container.innerHTML = `<p class="empty-state" style="color:#d32f2f;">Error: ${err.message}</p>`;
    }
}

// Edit point record
async function editPointRecord(recordId, currentPoints, tableTitle, contenderId, eventId) {
    const newPoints = prompt(`Edit points for ${tableTitle}:\n\nCurrent: ${currentPoints}\n\nEnter new points:`, currentPoints);
    if (newPoints === null || newPoints === '') return;

    const token = localStorage.getItem('adminToken');
    const msg = document.getElementById('editPointsMessage');

    try {
        const res = await fetch(`${API_BASE_URL}/events/${eventId}/contenders/${contenderId}/point-records/${recordId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ points_awarded: parseFloat(newPoints) })
        });
        const result = await res.json();
        if (result.success) {
            msg.innerHTML = `<div class="message success">✅ Points updated!</div>`;
            setTimeout(() => { msg.innerHTML = ''; }, 2000);
            loadPointAwardsForEdit();
        } else {
            msg.innerHTML = `<div class="message error">❌ ${result.error || result.message}</div>`;
        }
    } catch (err) {
        msg.innerHTML = `<div class="message error">❌ Error: ${err.message}</div>`;
    }
}

// Delete point record
async function deletePointRecord(recordId, contenderId, eventId) {
    if (!confirm('Are you sure you want to delete this point award?')) return;

    const token = localStorage.getItem('adminToken');
    const msg = document.getElementById('editPointsMessage');

    try {
        const res = await fetch(`${API_BASE_URL}/events/${eventId}/contenders/${contenderId}/point-records/${recordId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const result = await res.json();
        if (result.success) {
            msg.innerHTML = `<div class="message success">✅ Point award deleted!</div>`;
            setTimeout(() => { msg.innerHTML = ''; }, 2000);
            loadPointAwardsForEdit();
        } else {
            msg.innerHTML = `<div class="message error">❌ ${result.error || result.message}</div>`;
        }
    } catch (err) {
        msg.innerHTML = `<div class="message error">❌ Error: ${err.message}</div>`;
    }
}

function logout() {
    if (confirm('Are you sure you want to logout?')) {
        localStorage.removeItem('adminToken');
        localStorage.removeItem('adminUser');
        window.location.href = 'admin-login.html';
    }
}

// Past Winner Image Preview Functions
function previewPastWinnerImage(input) {
    if (input.files && input.files[0]) {
        const reader = new FileReader();
        reader.onload = function(e) {
            const preview = document.getElementById('pastWinnerImagePreview');
            const img = preview.querySelector('img');
            img.src = e.target.result;
            preview.style.display = 'block';
        };
        reader.readAsDataURL(input.files[0]);
    }
}

function removePastWinnerImage() {
    const input = document.getElementById('pastWinnerPicture');
    const preview = document.getElementById('pastWinnerImagePreview');
    input.value = '';
    preview.style.display = 'none';
    preview.querySelector('img').src = '';
}

// ===== PAST WINNERS MANAGEMENT =====
async function loadPastWinnersList() {
    const listDiv = document.getElementById('pastWinnersList');
    if (!listDiv) return;

    try {
        const res = await fetch(`${API_BASE_URL}/admin/past-winners`);
        const result = await res.json();

        if (!result.success || !result.data || result.data.length === 0) {
            listDiv.innerHTML = '<p class="empty-state">No past winners found</p>';
            return;
        }

        listDiv.innerHTML = result.data.map((winner, index) => `
            <div class="list-item">
                <div class="item-header" style="display:flex; align-items:center; gap:12px;">
                    <div style="width:64px; height:64px; border-radius:50%; overflow:hidden; background:linear-gradient(135deg, #FFD700, #FFA500); display:flex; align-items:center; justify-content:center; font-size:24px;">
                        ${winner.winner_picture ? `<img src="${escapeHtml(winner.winner_picture)}" style="width:100%; height:100%; object-fit:cover;"/>` : '🏆'}
                    </div>
                    <div style="flex:1;">
                        <h3 style="margin:0">${escapeHtml(winner.winner_name)}</h3>
                        <div style="color:#777; font-size:0.9em;">${escapeHtml(winner.event_name)}</div>
                    </div>
                    <span class="item-badge" style="background: linear-gradient(135deg, #FFD700, #FFA500);">${winner.winner_points || 0} pts</span>
                </div>
                <div class="item-details">
                    <span><strong>Class:</strong> ${escapeHtml(winner.winner_class) || 'N/A'}</span>
                    <span><strong>Country:</strong> ${escapeHtml(winner.winner_country) || 'N/A'}</span>
                    <span><strong>Date:</strong> ${new Date(winner.ended_at || winner.updated_at).toLocaleDateString()}</span>
                </div>
            </div>
        `).join('');
    } catch (err) {
        console.error('Error loading past winners:', err);
        listDiv.innerHTML = '<p class="empty-state">Error loading past winners</p>';
    }
}

async function handleAddPastWinner(e) {
    e.preventDefault();
    const token = localStorage.getItem('adminToken');
    const msgDiv = document.getElementById('pastWinnerMessage');
    const saveBtn = e.target.querySelector('button[type="submit"]');
    
    try {
        // Disable button and show loading
        saveBtn.disabled = true;
        saveBtn.textContent = 'Adding...';
        
        // Get form data
        const formData = new FormData(e.target);
        const pictureFile = document.getElementById('pastWinnerPicture').files[0];
        
        let pictureUrl = '';
        
        // Upload picture if provided
        if (pictureFile) {
            const uploadFormData = new FormData();
            uploadFormData.append('image', pictureFile);
            
            const uploadResponse = await fetch(`${API_BASE_URL}/admin/past-winners/upload`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`
                },
                body: uploadFormData
            });
            
            const uploadResult = await uploadResponse.json();
            if (!uploadResult.success) {
                throw new Error(uploadResult.error || 'Failed to upload picture');
            }
            pictureUrl = uploadResult.url;
        }
        
        // Prepare winner data
        const winnerData = {
            name: formData.get('name'),
            event_name: formData.get('event_name'),
            class: formData.get('class'),
            country: formData.get('country'),
            points: parseFloat(formData.get('points')) || 0,
            date: formData.get('date'),
            picture: pictureUrl,
            video: formData.get('video')
        };

        // Add past winner
        const response = await fetch(`${API_BASE_URL}/admin/past-winners`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(winnerData)
        });
        
        const result = await response.json();

        if (result.success) {
            msgDiv.innerHTML = '<div class="message success">✅ Past winner added successfully!</div>';
            document.getElementById('pastWinnerForm').reset();
            
            // Clear image preview
            document.getElementById('pastWinnerImagePreview').style.display = 'none';
            document.getElementById('pastWinnerImagePreview').querySelector('img').src = '';
            
            setTimeout(() => {
                toggleForm('add-past-winner-form');
                loadPastWinnersList();
            }, 1500);
        } else {
            msgDiv.innerHTML = `<div class="message error">❌ ${result.error || result.message}</div>`;
        }
    } catch (err) {
        msgDiv.innerHTML = `<div class="message error">❌ Error: ${err.message}</div>`;
    } finally {
        // Re-enable button
        saveBtn.disabled = false;
        saveBtn.textContent = 'Add Past Winner';
    }
}

// ===== HALL OF FAME MANAGEMENT =====
// Helper to normalize league names (matching bot logic)
function normalizeLeague(name) {
    if (!name) return 'Unknown League';
    // Remove "season", "season X", "1", "2" etc at the end
    return name
        .toLowerCase()
        .replace(/season\s*\d+/i, '')
        .replace(/\d+$/, '')
        .replace(/\s+/g, ' ')  // Collapse multiple spaces into one
        .trim()
        .replace(/\b\w/g, l => l.toUpperCase()); // Capitalize first letters
}

// Hall of Fame User Type Toggle
function toggleUserType() {
    const userType = document.querySelector('input[name="userType"]:checked').value;
    const existingUserSection = document.getElementById('existingUserSection');
    const existingUserSelect = document.getElementById('existingUserSelect');
    const playerNameInput = document.getElementById('hofPlayerName');
    const emailInput = document.getElementById('hofEmail');
    const phoneInput = document.getElementById('hofPhone');
    const playerImageInput = document.getElementById('hofPlayerImage');
    const playerImagePreview = document.getElementById('playerImagePreview');

    if (userType === 'existing') {
        existingUserSection.style.display = 'block';
        loadExistingUsers();
        // Clear form fields that will be populated from existing user
        playerNameInput.value = '';
        emailInput.value = '';
        phoneInput.value = '';
        playerImageInput.value = '';
        playerImagePreview.style.display = 'none';
        // Make player name readonly when selecting existing user
        playerNameInput.readOnly = true;
        emailInput.readOnly = true;
        phoneInput.readOnly = true;
    } else {
        existingUserSection.style.display = 'none';
        existingUserSelect.value = '';
        // Make fields editable for new user
        playerNameInput.readOnly = false;
        emailInput.readOnly = false;
        phoneInput.readOnly = false;
    }
}

// Load existing Hall of Fame users
async function loadExistingUsers() {
    const select = document.getElementById('existingUserSelect');
    select.innerHTML = '<option value="">Loading...</option>';

    try {
        const response = await fetch(`${API_BASE_URL}/admin/hall-of-fame-web/list`);
        const result = await response.json();

        if (!result.success || !Array.isArray(result.data)) {
            select.innerHTML = '<option value="">No existing users found</option>';
            return;
        }

        // Group users by player_name and collect their data
        const userMap = new Map();

        result.data.forEach(entry => {
            const key = entry.player_name.toLowerCase();
            if (!userMap.has(key)) {
                userMap.set(key, {
                    player_name: entry.player_name,
                    email: entry.email || '',
                    phone: entry.phone || '',
                    player_image: entry.player_image || '',
                    wins: []
                });
            }
            userMap.get(key).wins.push({
                id: entry.id,
                team_name: entry.team_name,
                season: entry.season,
                team_logo: entry.team_logo,
                league: entry.league
            });
        });

        if (userMap.size === 0) {
            select.innerHTML = '<option value="">No existing users found</option>';
            return;
        }

        select.innerHTML = '<option value="">-- Choose existing user --</option>';
        userMap.forEach((userData, key) => {
            const option = document.createElement('option');
            option.value = JSON.stringify(userData);
            option.textContent = `${userData.player_name} (${userData.wins.length}x winner${userData.wins.length > 1 ? 's' : ''})`;
            select.appendChild(option);
        });

    } catch (error) {
        console.error('Error loading existing users:', error);
        select.innerHTML = '<option value="">Error loading users</option>';
    }
}

// Load existing user data when selected
function loadExistingUserData() {
    const select = document.getElementById('existingUserSelect');
    const selectedValue = select.value;

    if (!selectedValue) {
        // Clear form if no user selected
        document.getElementById('hofPlayerName').value = '';
        document.getElementById('hofPlayerName').dataset.profileId = '';
        document.getElementById('hofEmail').value = '';
        document.getElementById('hofPhone').value = '';
        document.getElementById('playerImagePreview').style.display = 'none';
        return;
    }

    try {
        const userData = JSON.parse(selectedValue);

        // Populate form with existing user data
        document.getElementById('hofPlayerName').value = userData.player_name || '';
        document.getElementById('hofEmail').value = userData.email || '';
        document.getElementById('hofPhone').value = userData.phone || '';
        document.getElementById('hofPlayerName').dataset.profileId = userData.profile_id || '';

        // Show player image if exists
        if (userData.player_image) {
            const preview = document.getElementById('playerImagePreview');
            preview.querySelector('img').src = userData.player_image;
            preview.style.display = 'block';
        } else {
            document.getElementById('playerImagePreview').style.display = 'none';
        }

    } catch (error) {
        console.error('Error parsing user data:', error);
    }
}

async function loadTrophyCategories() {
    const categoriesList = document.getElementById('trophyCategoriesList');
    const categorySelects = [
        document.getElementById('hofLeague'),
        document.getElementById('editHofLeague')
    ].filter(Boolean);

    try {
        const response = await fetch(`${API_BASE_URL}/admin/trophy-categories`);
        const result = await response.json();
        if (!result.success || !Array.isArray(result.data)) {
            throw new Error(result.error || 'Unable to load trophy categories');
        }

        const categories = result.data;
        categorySelects.forEach(select => {
            const previousValue = select.value;
            select.innerHTML = '<option value="">-- Choose a category --</option>' +
                categories.map(category => `<option value="${escapeHtml(category.name)}">${escapeHtml(category.name)} (${formatNumber(category.points)} pts)</option>`).join('');
            if (categories.some(category => category.name === previousValue)) select.value = previousValue;
        });

        if (categoriesList) {
            const entriesResponse = await fetch(`${API_BASE_URL}/admin/hall-of-fame-web/list`);
            const entriesResult = await entriesResponse.json();
            if (!entriesResult.success || !Array.isArray(entriesResult.data)) {
                throw new Error(entriesResult.error || 'Unable to check category achievements');
            }
            const usedCategories = new Set(entriesResult.data.map(entry => entry.league));

            categoriesList.innerHTML = categories.length
                ? categories.map(category => `
                    <div class="list-item trophy-category-item" data-category-id="${category.id}">
                        <div class="trophy-category-info">
                            <strong>${escapeHtml(category.name)}</strong>
                            <span class="item-badge">${formatNumber(category.points)} pts per achievement</span>
                        </div>
                        <div class="item-actions">
                            <button type="button" class="btn btn-small btn-secondary" onclick="editTrophyCategory('${category.id}', decodeURIComponent('${encodeURIComponent(category.name).replace(/'/g, '%27')}'), ${Number(category.points)})">Edit</button>
                            ${usedCategories.has(category.name) ? '' : `<button type="button" class="btn btn-small btn-danger" onclick="deleteTrophyCategory('${category.id}')">Delete</button>`}
                        </div>
                    </div>
                `).join('')
                : '<p class="empty-state">No categories yet. Add one before recording a trophy achievement.</p>';
        }
        return categories;
    } catch (error) {
        console.error('Error loading trophy categories:', error);
        if (categoriesList) categoriesList.innerHTML = `<p class="empty-state">Unable to load categories: ${escapeHtml(error.message)}</p>`;
        throw error;
    }
}

async function handleAddTrophyCategory(event) {
    event.preventDefault();
    const message = document.getElementById('trophyCategoryMessage');
    const token = localStorage.getItem('adminToken');
    const payload = {
        name: document.getElementById('trophyCategoryName').value.trim(),
        points: Number(document.getElementById('trophyCategoryPoints').value)
    };

    try {
        const response = await fetch(`${API_BASE_URL}/admin/trophy-categories`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify(payload)
        });
        const result = await response.json();
        if (!result.success) throw new Error(result.error || 'Unable to add category');
        document.getElementById('trophyCategoryForm').reset();
        document.getElementById('trophyCategoryPoints').value = '0';
        message.innerHTML = '<div class="message success">Category added.</div>';
        await loadTrophyCategories();
    } catch (error) {
        message.innerHTML = `<div class="message error">${escapeHtml(error.message)}</div>`;
    }
}

async function reconcileTrophyHistoryNow() {
    shouldReconcileTrophyHistory = true;
    await loadHallOfFameList();
}

function editTrophyCategory(categoryId, currentName, currentPoints) {
    const row = Array.from(document.querySelectorAll('.trophy-category-item'))
        .find(item => item.dataset.categoryId === categoryId);
    if (!row) return;

    row.innerHTML = `
        <form class="trophy-category-edit-form" onsubmit="saveTrophyCategory(event, '${categoryId}')">
            <label>
                <span>Category name</span>
                <input name="name" type="text" value="${escapeHtml(currentName)}" required>
            </label>
            <label>
                <span>Points per achievement</span>
                <input name="points" type="number" min="0" step="0.01" value="${Number(currentPoints)}" required>
            </label>
            <div class="item-actions">
                <button type="submit" class="btn btn-small btn-primary">Save</button>
                <button type="button" class="btn btn-small btn-secondary" onclick="loadTrophyCategories().catch(error => alert(error.message))">Cancel</button>
            </div>
        </form>
    `;
}

async function saveTrophyCategory(event, categoryId) {
    event.preventDefault();
    const form = event.currentTarget;
    const name = form.elements.name.value.trim();
    const points = Number(form.elements.points.value);
    if (!name || !Number.isFinite(points) || points < 0) {
        alert('Enter a category name and non-negative point value.');
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/admin/trophy-categories/${categoryId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('adminToken')}` },
            body: JSON.stringify({ name: name.trim(), points })
        });
        const result = await response.json();
        if (!result.success) throw new Error(result.error || 'Unable to update category');
        await loadTrophyCategories();
        await loadHallOfFameList();
    } catch (error) {
        alert(`Unable to update category: ${error.message}`);
    }
}

async function deleteTrophyCategory(categoryId) {
    if (!confirm('Delete this trophy category? Categories with recorded achievements cannot be deleted.')) return;
    try {
        const response = await fetch(`${API_BASE_URL}/admin/trophy-categories/${categoryId}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${localStorage.getItem('adminToken')}` }
        });
        const result = await response.json();
        if (!result.success) throw new Error(result.error || 'Unable to delete category');
        await loadTrophyCategories();
    } catch (error) {
        alert(`Unable to delete category: ${error.message}`);
    }
}

async function loadHallOfFameList() {
    const listDiv = document.getElementById('hallOfFameList');
    if (!listDiv) return;

    try {
        await loadTrophyCategories();
        if (shouldReconcileTrophyHistory) {
            const reconcileResponse = await fetch(`${API_BASE_URL}/admin/trophy-history/reconcile`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${localStorage.getItem('adminToken')}` }
            });
            const reconcileResult = await reconcileResponse.json();
            if (!reconcileResult.success) throw new Error(reconcileResult.error || 'Unable to reconcile trophy history');
            shouldReconcileTrophyHistory = false;
            const reconciliation = reconcileResult.data;
            const status = document.getElementById('trophyCategoryMessage');
            if (status) {
                const issueList = reconciliation.issues.length
                    ? `<ul>${reconciliation.issues.map(issue => `<li>${escapeHtml(issue.entryId)}: ${escapeHtml(issue.error)}</li>`).join('')}</ul>`
                    : '';
                status.innerHTML = `<div class="message">${reconciliation.entriesProcessed} existing trophy record(s) checked; ${reconciliation.entriesAssigned} assigned to event periods; ${reconciliation.entriesScored} scored; ${reconciliation.entriesPending} pending a matching contender or event.${issueList}</div>`;
            }
        }
        const res = await fetch(`${API_BASE_URL}/admin/hall-of-fame-web`);
        const result = await res.json();

        if (!result.success || !result.data || Object.keys(result.data).length === 0) {
            listDiv.innerHTML = '<p class="empty-state">No Hall of Fame entries yet</p>';
            return;
        }

        let html = '';
        
        // Loop through leagues
        for (const [leagueName, players] of Object.entries(result.data)) {
            html += `
                <div style="margin-bottom: 40px; background: white; border-radius: 15px; overflow: hidden; box-shadow: 0 5px 20px rgba(0,0,0,0.1);">
                    <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 20px 25px;">
                        <h3 style="margin: 0; font-size: 22px; display: flex; align-items: center; gap: 10px;">
                            🏆 ${escapeHtml(leagueName)}
                        </h3>
                    </div>
                    <div style="padding: 20px;">
            `;
            
            // Loop through players in this league
            for (const [playerName, playerData] of Object.entries(players)) {
                const winCount = playerData.wins.length;
                
                html += `
                    <div style="margin-bottom: 20px; padding: 20px; background: #f8f9fa; border-radius: 12px; border-left: 4px solid #FFD700;">
                        <div style="display: flex; align-items: center; gap: 15px; margin-bottom: 15px;">
                            ${playerData.player_image ? 
                                `<img src="${escapeHtml(playerData.player_image)}" style="width: 60px; height: 60px; border-radius: 50%; object-fit: cover; border: 3px solid #FFD700;" />` :
                                `<div style="width: 60px; height: 60px; border-radius: 50%; background: linear-gradient(135deg, #FFD700, #FFA500); display: flex; align-items: center; justify-content: center; font-size: 24px;">👤</div>`
                            }
                            <div style="flex: 1;">
                                <h4 style="margin: 0; font-size: 18px; color: #333;">${escapeHtml(playerName)}</h4>
                                <span style="background: #FFD700; color: #333; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: bold;">
                                    ${winCount}x Winner
                                </span>
                            </div>
                            <button onclick="openEditHallOfFameModal('${playerData.wins[0]?.id || ''}', '${escapeHtml(playerName)}', '${escapeHtml(leagueName)}', '${escapeHtml(playerData.player_image || '')}', '${escapeHtml(playerData.wins[0]?.team_name || '')}', '${playerData.wins[0]?.season || ''}', '${escapeHtml(playerData.wins[0]?.team_logo || '')}')" class="btn btn-small btn-primary">✏️ Edit Player</button>
                        </div>
                        
                        <div style="display: flex; flex-wrap: wrap; gap: 10px;">
                            ${playerData.wins.map(win => `
                                <div style="display: flex; align-items: center; gap: 8px; background: white; padding: 10px 15px; border-radius: 8px; box-shadow: 0 2px 5px rgba(0,0,0,0.1);">
                                    ${win.team_logo ? 
                                        `<img src="${escapeHtml(win.team_logo)}" style="width: 30px; height: 30px; object-fit: contain;" />` :
                                        `<div style="width: 30px; height: 30px; background: #ddd; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 12px;">⚽</div>`
                                    }
                                    <div>
                                        <div style="font-weight: 600; font-size: 13px;">${escapeHtml(win.team_name)}</div>
                                        <div style="font-size: 11px; color: #666;">Season ${win.season} · ${win.event_name ? `Balloon d'Or: ${escapeHtml(win.event_name)}` : 'Pending event assignment'}</div>
                                    </div>
                                    <button onclick="deleteHallOfFameEntry('${win.id}')" style="background: #ff4444; color: white; border: none; width: 24px; height: 24px; border-radius: 50%; cursor: pointer; font-size: 12px; margin-left: 5px;">×</button>
                                    <button onclick="openEditHallOfFameModal('${win.id}', '${escapeHtml(playerName)}', '${escapeHtml(leagueName)}', '${escapeHtml(playerData.player_image || '')}', '${escapeHtml(win.team_name)}', '${win.season}', '${escapeHtml(win.team_logo || '')}')" style="background: #667eea; color: white; border: none; width: 24px; height: 24px; border-radius: 50%; cursor: pointer; font-size: 12px; margin-left: 5px;">✏️</button>
                                    <button onclick="resendHallOfFameEmail('${win.id}')" style="background: #28a745; color: white; border: none; width: 24px; height: 24px; border-radius: 50%; cursor: pointer; font-size: 12px; margin-left: 5px;" title="Resend Hall of Fame Email">📧</button>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                `;
            }
            
            html += '</div></div>';
        }

        listDiv.innerHTML = html;
    } catch (err) {
        console.error('Error loading Hall of Fame:', err);
        listDiv.innerHTML = '<p class="empty-state">Error loading Hall of Fame</p>';
    }
}

// Edit Hall of Fame entry
async function editHallOfFameEntry(playerName, league) {
    const newTeam = prompt(`Edit ${playerName}'s team in ${league}:\nEnter new team name:`);
    if (!newTeam) return;
    
    const newSeason = prompt('Enter season number:');
    if (!newSeason) return;
    
    const newLogo = prompt('Enter team logo URL (optional):');
    
    // For now, we'll add a new entry. To properly edit, we'd need the entry ID
    // This is a simplified version - you may want to implement a modal for better UX
    alert('To edit existing entries, please delete the old entry and add a new one with updated information.');
}

// Delete Hall of Fame entry
async function deleteHallOfFameEntry(entryId) {
    if (!confirm('Are you sure you want to delete this Hall of Fame entry?')) return;
    
    const token = localStorage.getItem('adminToken');
    
    try {
        const res = await fetch(`${API_BASE_URL}/admin/hall-of-fame-web/${entryId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        const result = await res.json();
        
        if (result.success) {
            alert('Entry deleted successfully');
            loadHallOfFameList();
        } else {
            alert('Error: ' + (result.error || result.message));
        }
    } catch (err) {
        alert('Error deleting entry: ' + err.message);
    }
}

async function handleAddHallOfFame(e) {
    e.preventDefault();
    const token = localStorage.getItem('adminToken');
    const msgDiv = document.getElementById('hallOfFameMessage');
    
    msgDiv.innerHTML = '<div class="message">⏳ Processing Hall of Fame entry...</div>';

    try {
        // Check user type
        const userType = document.querySelector('input[name="userType"]:checked').value;
        
        // For existing users, validate that a user is selected
        if (userType === 'existing') {
            const existingUserSelect = document.getElementById('existingUserSelect');
            if (!existingUserSelect.value) {
                msgDiv.innerHTML = '<div class="message error">❌ Please select an existing user</div>';
                return;
            }
        }

        // Validate that a team was selected
        const teamName = document.getElementById('hofTeam').value.trim();
        if (!teamName) {
            msgDiv.innerHTML = '<div class="message error">❌ Please search and select a team</div>';
            return;
        }

        // Get team logo URL from the preview or use existing cached URL
        let teamLogoUrl = '';
        
        // Check if there's a manually uploaded logo file
        const teamLogoFile = document.getElementById('hofTeamLogo').files[0];
        if (teamLogoFile) {
            console.log('[handleAddHallOfFame] Uploading manually selected logo');
            msgDiv.innerHTML = '<div class="message">⏳ Uploading team logo...</div>';
            
            const logoFormData = new FormData();
            logoFormData.append('image', teamLogoFile);
            
            const logoRes = await fetch(`${API_BASE_URL}/admin/hall-of-fame-web/upload`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`
                },
                body: logoFormData
            });
            
            const logoResult = await logoRes.json();
            if (logoResult.success) {
                teamLogoUrl = logoResult.url;
                console.log('[handleAddHallOfFame] Manual logo uploaded:', teamLogoUrl);
            }
        } else {
            // Use auto-fetched and cached logo
            const preview = document.getElementById('teamLogoPreview');
            if (preview && preview.style.display !== 'none') {
                const logoImg = preview.querySelector('img');
                if (logoImg && logoImg.src) {
                    teamLogoUrl = logoImg.src;
                    console.log('[handleAddHallOfFame] Using auto-fetched cached logo:', teamLogoUrl);
                }
            }
        }

        // Upload player image if selected (only for new users or when explicitly uploaded)
        let playerImageUrl = '';
        const playerImageFile = document.getElementById('hofPlayerImage').files[0];
        if (playerImageFile) {
            msgDiv.innerHTML = '<div class="message">⏳ Uploading player image...</div>';
            
            const imageFormData = new FormData();
            imageFormData.append('image', playerImageFile);
            
            const imageRes = await fetch(`${API_BASE_URL}/admin/hall-of-fame-web/upload`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`
                },
                body: imageFormData
            });
            
            const imageResult = await imageRes.json();
            if (imageResult.success) {
                playerImageUrl = imageResult.url;
            }
        }

        msgDiv.innerHTML = '<div class="message">⏳ Saving to database...</div>';

        // Prepare Hall of Fame entry data
        const hofData = {
            player_name: document.getElementById('hofPlayerName').value,
            league: document.getElementById('hofLeague').value,
            team_name: teamName,
            season: parseInt(document.getElementById('hofSeason').value) || 1,
            profile_id: document.getElementById('hofPlayerName').dataset.profileId || null,
            awarded_at: document.getElementById('hofAwardedAt').value
                ? new Date(`${document.getElementById('hofAwardedAt').value}T12:00:00`).toISOString()
                : new Date().toISOString(),
            team_logo: teamLogoUrl,
            player_image: playerImageUrl,
            email: document.getElementById('hofEmail').value || '',
            phone: document.getElementById('hofPhone').value || ''
        };

        // For existing users, if no new player image was uploaded, keep the existing one
        if (userType === 'existing' && !playerImageUrl) {
            const existingUserData = JSON.parse(document.getElementById('existingUserSelect').value);
            hofData.player_image = existingUserData.player_image || '';
        }

        console.log('[handleAddHallOfFame] Submitting data:', hofData);

        const res = await fetch(`${API_BASE_URL}/admin/hall-of-fame-web`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(hofData)
        });

        const result = await res.json();

        if (result.success) {
            const scoreMessage = result.data?.scoring_warning
                ? ` Trophy was saved, but points need attention: ${result.data.scoring_warning}`
                : result.data?.points_applied
                    ? ` ${formatNumber(result.data.points_awarded)} event points awarded.`
                    : result.data?.event_id
                        ? ' Saved; event points will be applied when this player is added to the event.'
                        : ' Saved; waiting for the next Balloon d’Or event to be created.';
            const messageClass = result.data?.scoring_warning ? 'error' : 'success';
            msgDiv.innerHTML = `<div class="message ${messageClass}">✅ Hall of Fame entry added successfully.${scoreMessage}</div>`;
            document.getElementById('hallOfFameForm').reset();
            document.getElementById('teamLogoPreview').style.display = 'none';
            document.getElementById('playerImagePreview').style.display = 'none';
            document.getElementById('hofTeamLogoBtn').textContent = '📤 Manual Upload (Optional)';
            document.getElementById('hofTeamLogoBtn').style.opacity = '1';
            // Reset user type to new and hide existing user section
            document.querySelector('input[name="userType"][value="new"]').checked = true;
            document.getElementById('existingUserSection').style.display = 'none';
            // Make fields editable again
            document.getElementById('hofPlayerName').readOnly = false;
            document.getElementById('hofPlayerName').dataset.profileId = '';
            document.getElementById('hofEmail').readOnly = false;
            document.getElementById('hofPhone').readOnly = false;
            document.getElementById('hofAwardedAt').value = new Date().toISOString().slice(0, 10);
            setTimeout(() => {
                toggleForm('add-hall-of-fame-form');
                loadHallOfFameList();
            }, 1500);
        } else {
            msgDiv.innerHTML = `<div class="message error">❌ ${result.error || result.message}</div>`;
        }
    } catch (err) {
        console.error('[handleAddHallOfFame] Error:', err);
        msgDiv.innerHTML = `<div class="message error">❌ Error: ${err.message}</div>`;
    }
}

function setTeamLogoPreview(logoUrl, options = {}) {
    const preview = document.getElementById('teamLogoPreview');
    const img = preview ? preview.querySelector('img') : null;
    const logoBtn = document.getElementById('hofTeamLogoBtn');
    const statusEl = document.getElementById('hofTeamSearchStatus');

    if (!preview || !img) {
        return false;
    }

    if (!logoUrl) {
        preview.style.display = 'none';
        img.removeAttribute('src');
        if (logoBtn) {
            logoBtn.textContent = '📤 Manual Upload (Optional)';
            logoBtn.style.opacity = '1';
        }
        if (statusEl && options.statusText) {
            statusEl.innerHTML = options.statusText;
        }
        return false;
    }

    img.onerror = function() {
        preview.style.display = 'none';
        img.removeAttribute('src');
        if (statusEl) {
            statusEl.innerHTML = '⚠️ Team found — logo could not be loaded. You can upload one manually.';
        }
        if (logoBtn) {
            logoBtn.textContent = '📤 Manual Upload (Optional)';
            logoBtn.style.opacity = '1';
        }
    };

    img.onload = function() {
        if (statusEl && options.statusText) {
            statusEl.innerHTML = options.statusText;
        }
    };

    img.src = logoUrl;
    img.alt = options.teamName ? `${options.teamName} logo` : 'Team logo';
    preview.style.display = 'block';

    if (logoBtn) {
        const isManual = !!options.isManual;
        logoBtn.textContent = isManual ? '📤 Manual Logo ✓' : '📥 Logo Auto-fetched ✓';
        logoBtn.style.opacity = isManual ? '1' : '0.7';
    }

    return true;
}

// Image preview functionality
document.addEventListener('DOMContentLoaded', function() {
    // Team logo preview
    const teamLogoInput = document.getElementById('hofTeamLogo');
    if (teamLogoInput) {
        teamLogoInput.addEventListener('change', function(e) {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = function(e) {
                    setTeamLogoPreview(e.target.result, {
                        teamName: document.getElementById('hofTeam')?.value || document.getElementById('hofTeamSearch')?.value || 'Team',
                        isManual: true,
                        statusText: '✅ Manual logo loaded.'
                    });
                };
                reader.readAsDataURL(file);
            }
        });
    }

    // Player image preview
    const playerImageInput = document.getElementById('hofPlayerImage');
    if (playerImageInput) {
        playerImageInput.addEventListener('change', function(e) {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = function(e) {
                    const preview = document.getElementById('playerImagePreview');
                    preview.querySelector('img').src = e.target.result;
                    preview.style.display = 'block';
                };
                reader.readAsDataURL(file);
            }
        });
    }

    // Hall of Fame form submission
    const hallOfFameForm = document.getElementById('hallOfFameForm');
    if (hallOfFameForm) {
        hallOfFameForm.addEventListener('submit', handleAddHallOfFame);
    }

    // Team search functionality
    const hofTeamSearch = document.getElementById('hofTeamSearch');
    if (hofTeamSearch) {
        let searchTimeout = null;
        let activeRequestId = 0;
        let activeController = null;

        hofTeamSearch.addEventListener('input', function(e) {
            const value = e.target.value;
            const query = value.trim();

            if (searchTimeout) {
                clearTimeout(searchTimeout);
                searchTimeout = null;
            }

            if (activeController) {
                activeController.abort();
                activeController = null;
            }

            if (query.length < 2) {
                activeRequestId += 1;
                document.getElementById('hofTeamSearchResults').style.display = 'none';
                document.getElementById('hofTeamSearchStatus').innerHTML = '';
                return;
            }

            const requestId = ++activeRequestId;
            document.getElementById('hofTeamSearchStatus').innerHTML = '⏳ Waiting for team name...';

            searchTimeout = setTimeout(async () => {
                if (requestId !== activeRequestId) {
                    return;
                }

                const controller = new AbortController();
                activeController = controller;
                await searchAndDisplayTeams(query, { requestId, signal: controller.signal });
            }, 1000);
        });

        // Close results when clicking outside
        document.addEventListener('click', function(e) {
            if (!e.target.closest('.form-group')) {
                document.getElementById('hofTeamSearchResults').style.display = 'none';
            }
        });
    }

    // Manual logo upload button
    const hofTeamLogoBtn = document.getElementById('hofTeamLogoBtn');
    if (hofTeamLogoBtn) {
        hofTeamLogoBtn.addEventListener('click', function(e) {
            e.preventDefault();
            document.getElementById('hofTeamLogo').click();
        });
    }

    // Handle manual logo upload
    const hofTeamLogo = document.getElementById('hofTeamLogo');
    if (hofTeamLogo) {
        hofTeamLogo.addEventListener('change', function(e) {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = function(e) {
                    setTeamLogoPreview(e.target.result, {
                        teamName: document.getElementById('hofTeam')?.value || document.getElementById('hofTeamSearch')?.value || 'Team',
                        isManual: true,
                        statusText: '✅ Manual logo loaded.'
                    });
                };
                reader.readAsDataURL(file);
            }
        });
    }
});

/**
 * Search for teams and display results
 */
async function searchAndDisplayTeams(query, options = {}) {
    const { requestId, signal } = options;

    try {
        console.log(`[searchAndDisplayTeams] Searching for: ${query}`);
        document.getElementById('hofTeamSearchStatus').innerHTML = '🔍 Searching teams...';

        const teamData = await window.fetchAndCacheTeamLogo(query, { signal });

        if (requestId && requestId !== Number(document.getElementById('hofTeamSearch')?.dataset?.activeRequestId || requestId)) {
            return;
        }

        if (teamData) {
            const resultsDiv = document.getElementById('hofTeamSearchResults');
            resultsDiv.innerHTML = `
                <div style="padding: 12px; cursor: pointer; border-bottom: 1px solid #eee; display: flex; align-items: center; gap: 12px; hover:background: #f5f5f5;" onmouseover="this.style.background='#f5f5f5'" onmouseout="this.style.background='white'" onclick="selectTeamForHallOfFame('${escapeHtml(teamData.name)}', '${escapeHtml(teamData.logo || '')}')">
                    ${teamData.logo ? `<img src="${escapeHtml(teamData.logo)}" style="width: 40px; height: 40px; object-fit: contain; border-radius: 4px;">` : '<div style="width: 40px; height: 40px; background: #ddd; border-radius: 4px; display: flex; align-items: center; justify-content: center;">⚽</div>'}
                    <div>
                        <div style="font-weight: 600; font-size: 14px;">${escapeHtml(teamData.name)}</div>
                        <div style="font-size: 12px; color: #666;">Click to select</div>
                    </div>
                </div>
            `;
            resultsDiv.style.display = 'block';

            const inputValue = document.getElementById('hofTeamSearch').value;
            if (inputValue.trim() && inputValue.trim() === query) {
                selectTeamForHallOfFame(inputValue.trim(), teamData.logo, '✅ Team found — logo loaded.');
            } else {
                selectTeamForHallOfFame(teamData.name, teamData.logo, '✅ Team found — logo loaded.');
            }
        } else {
            document.getElementById('hofTeamSearchResults').innerHTML = '<div style="padding: 12px; text-align: center; color: #666;">❌ Team not found</div>';
            document.getElementById('hofTeamSearchResults').style.display = 'block';
            document.getElementById('hofTeamSearchStatus').innerHTML = '❌ No teams found. Try another name or use manual upload.';
        }
    } catch (error) {
        if (error && error.name === 'AbortError') {
            console.log('[searchAndDisplayTeams] Search aborted due to new input');
            return;
        }
        console.error('[searchAndDisplayTeams] Error:', error);
        document.getElementById('hofTeamSearchStatus').innerHTML = '⚠️ Search error. Try manual upload.';
    }
}

/**
 * Select a team for Hall of Fame
 */
function selectTeamForHallOfFame(teamName, logoUrl, statusText = '✅ Team found!') {
    console.log(`[selectTeamForHallOfFame] Selected: ${teamName}`);

    document.getElementById('hofTeam').value = teamName;
    document.getElementById('hofTeamSearch').value = teamName;
    document.getElementById('hofTeamSearchResults').style.display = 'none';

    if (logoUrl) {
        setTeamLogoPreview(logoUrl, {
            teamName,
            isManual: false,
            statusText
        });
    } else {
        setTeamLogoPreview(null, {
            teamName,
            statusText: '⚠️ Team found — no logo available. You can upload one manually.'
        });
        document.getElementById('hofTeamSearchStatus').innerHTML = '⚠️ Team found — no logo available. You can upload one manually.';
    }

    console.log(`[selectTeamForHallOfFame] Team auto-filled with logo from TheSportsDB`);
}

// Mobile Sidebar Toggle
function setupMobileSidebar() {
    const sidebarToggle = document.getElementById('sidebarToggle');
    const sidebar = document.querySelector('.sidebar');
    const overlay = document.querySelector('.sidebar-overlay');
    
    if (sidebarToggle && sidebar && overlay) {
        sidebarToggle.addEventListener('click', function() {
            const isActive = sidebar.classList.toggle('active');
            document.body.classList.toggle('sidebar-open', isActive);
            sidebarToggle.textContent = isActive ? '✕' : '☰';
        });
        
        // Close sidebar when clicking outside or on overlay
        const closeSidebar = function() {
            if (sidebar.classList.contains('active')) {
                sidebar.classList.remove('active');
                document.body.classList.remove('sidebar-open');
                sidebarToggle.textContent = '☰';
            }
        };
        
        document.addEventListener('click', function(event) {
            if (!sidebar.contains(event.target) && !sidebarToggle.contains(event.target)) {
                closeSidebar();
            }
        });
        
        overlay.addEventListener('click', closeSidebar);
        
        // Close sidebar when clicking on a nav item
        const navItems = sidebar.querySelectorAll('.nav-item');
        navItems.forEach(item => {
            item.addEventListener('click', closeSidebar);
        });
    }
}

// Hall of Fame Edit Functions
async function openEditHallOfFameModal(hofId, playerName, league, playerImage, entryId, team, season, teamLogo) {
    const modal = document.getElementById('editHallOfFameModal');
    
    // If we have a hofId, fetch the complete entry data
    if (hofId) {
        try {
            const response = await fetch(`${API_BASE_URL}/admin/hall-of-fame-web/${hofId}`, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('adminToken')}`
                }
            });
            
            if (response.ok) {
                const result = await response.json();
                
                if (result.success && result.data) {
                    const entry = result.data;
                    
                    // Set current values from fetched data
                    document.getElementById('editHofId').value = entry.id || '';
                    document.getElementById('editHofPlayerName').value = entry.player_name || '';
                    document.getElementById('editHofLeague').value = entry.league || '';
                    document.getElementById('editHofTeam').value = entry.team_name || '';
                    document.getElementById('editHofSeason').value = entry.season || '';
                    document.getElementById('editHofAwardedAt').value = entry.awarded_at
                        ? new Date(entry.awarded_at).toISOString().slice(0, 10)
                        : '';
                    document.getElementById('editHofEmail').value = entry.email || '';
                    document.getElementById('editHofPhone').value = entry.phone || '';
                    
                    // Show image previews if URLs exist
                    if (entry.player_image) {
                        const playerPreview = document.getElementById('editPlayerImagePreview');
                        if (playerPreview) {
                            playerPreview.querySelector('img').src = entry.player_image;
                            playerPreview.style.display = 'block';
                        }
                    }
                    
                    if (entry.team_logo) {
                        const teamPreview = document.getElementById('editTeamLogoPreview');
                        if (teamPreview) {
                            teamPreview.querySelector('img').src = entry.team_logo;
                            teamPreview.style.display = 'block';
                        }
                    }
                } else {
                    console.error('No data in API response');
                }
            } else {
                const errorText = await response.text();
                console.error('API Error Response:', errorText);
            }
        } catch (error) {
            console.error('Error fetching Hall of Fame entry:', error);
        }
    } else {
        setFallbackValues();
    }
    
    function setFallbackValues() {
        // Set current values from parameters
        document.getElementById('editHofId').value = entryId || hofId || '';
        document.getElementById('editHofPlayerName').value = playerName || '';
        document.getElementById('editHofLeague').value = league || '';
        document.getElementById('editHofTeam').value = team || '';
        document.getElementById('editHofSeason').value = season || '';
        document.getElementById('editHofEmail').value = '';
        document.getElementById('editHofPhone').value = '';
        
        // Clear file inputs to prevent caching
        document.getElementById('editHofPlayerImage').value = '';
        document.getElementById('editHofTeamLogo').value = '';
        
        // Hide image previews
        document.getElementById('editPlayerImagePreview').style.display = 'none';
        document.getElementById('editTeamLogoPreview').style.display = 'none';
    }
    
    // Clear any previous messages
    document.getElementById('editHallOfFameMessage').innerHTML = '';
    
    // Show modal
    modal.style.display = 'block';
    
    // Only clear form if we're using fallback values (no API call)
    if (!hofId) {
        setTimeout(() => {
            const editHofForm = document.getElementById('editHallOfFameForm');
            if (editHofForm) {
                editHofForm.reset();
                
                // Clear file inputs explicitly
                document.getElementById('editHofPlayerImage').value = '';
                document.getElementById('editHofTeamLogo').value = '';
                
                // Hide image previews
                document.getElementById('editPlayerImagePreview').style.display = 'none';
                document.getElementById('editTeamLogoPreview').style.display = 'none';
            }
        }, 100);
    }
}

function closeEditHallOfFameModal() {
    const modal = document.getElementById('editHallOfFameModal');
    modal.style.display = 'none';
}

// Handle edit form submission
document.addEventListener('DOMContentLoaded', function() {
    // ... existing code ...
    
    // Add file upload handlers for Hall of Fame edit
    const editPlayerImageInput = document.getElementById('editHofPlayerImage');
    const editTeamLogoInput = document.getElementById('editHofTeamLogo');
    const editPlayerImagePreview = document.getElementById('editPlayerImagePreview');
    const editTeamLogoPreview = document.getElementById('editTeamLogoPreview');
    
    // Handle player image upload
    if (editPlayerImageInput) {
        editPlayerImageInput.addEventListener('change', function(e) {
            const file = e.target.files[0];
            if (file && file.type.startsWith('image/')) {
                const reader = new FileReader();
                reader.onload = function(e) {
                    editPlayerImagePreview.querySelector('img').src = e.target.result;
                    editPlayerImagePreview.style.display = 'block';
                };
                reader.readAsDataURL(file);
            }
        });
        
        // Add drag and drop
        setupDragAndDrop(editPlayerImageInput, editPlayerImagePreview);
    }
    
    // Handle team logo upload
    if (editTeamLogoInput) {
        editTeamLogoInput.addEventListener('change', function(e) {
            const file = e.target.files[0];
            if (file && file.type.startsWith('image/')) {
                const reader = new FileReader();
                reader.onload = function(e) {
                    editTeamLogoPreview.querySelector('img').src = e.target.result;
                    editTeamLogoPreview.style.display = 'block';
                };
                reader.readAsDataURL(file);
            }
        });
        
        // Add drag and drop
        setupDragAndDrop(editTeamLogoInput, editTeamLogoPreview);
    }
    
    // Add Hall of Fame edit form handler
    const editHofForm = document.getElementById('editHallOfFameForm');
    if (editHofForm) {
        editHofForm.addEventListener('submit', async function(e) {
            e.preventDefault();
            
            const formData = new FormData(editHofForm);
            const data = {
                hofId: formData.get('hofId'),
                playerName: formData.get('editHofPlayerName'),
                league: formData.get('editHofLeague'),
                team: formData.get('editHofTeam'),
                season: formData.get('editHofSeason'),
                awardedAt: document.getElementById('editHofAwardedAt').value
                    ? new Date(`${document.getElementById('editHofAwardedAt').value}T12:00:00`).toISOString()
                    : undefined,
                email: formData.get('editHofEmail'),
                phone: formData.get('editHofPhone')
            };
            
            // Handle file uploads
            const playerImageFile = editPlayerImageInput.files[0];
            const teamLogoFile = editTeamLogoInput.files[0];
            
            if (playerImageFile) {
                data.playerImageFile = playerImageFile;
            }
            if (teamLogoFile) {
                data.teamLogoFile = teamLogoFile;
            }
            
            try {
                // Show loading state
                const saveBtn = editHofForm.querySelector('.btn-primary');
                const originalText = saveBtn.textContent;
                saveBtn.textContent = 'Updating...';
                saveBtn.disabled = true;
                
                // Create FormData for file upload
                const uploadFormData = new FormData();
                Object.keys(data).forEach(key => {
                    uploadFormData.append(key, data[key]);
                });
                
                // Call API to update Hall of Fame
                const response = await fetch(`${API_BASE_URL}/admin/hall-of-fame-web/${formData.get('hofId')}`, {
                    method: 'PUT',
                    headers: { Authorization: `Bearer ${localStorage.getItem('adminToken')}` },
                    body: uploadFormData
                });
                
                const result = await response.json();
                
                if (result.success) {
                    document.getElementById('editHallOfFameMessage').innerHTML = 
                        result.warning
                            ? `<div class="error-message">Entry updated, but event points need attention: ${escapeHtml(result.warning)}</div>`
                            : '<div class="success-message">✅ Hall of Fame entry updated successfully!</div>';
                    
                    setTimeout(() => {
                        closeEditHallOfFameModal();
                        loadHallOfFameList(); // Reload the list
                    }, 1500);
                } else {
                    document.getElementById('editHallOfFameMessage').innerHTML = 
                        `<div class="error-message">❌ Error updating entry: ${result.message || 'Unknown error'}</div>`;
                }
                
            } catch (error) {
                console.error('Error updating Hall of Fame:', error);
                document.getElementById('editHallOfFameMessage').innerHTML = 
                    '<div class="error-message">❌ Error updating entry. Please try again.</div>';
            } finally {
                // Reset button state
                const saveBtn = editHofForm.querySelector('.btn-primary');
                saveBtn.textContent = 'Update Entry';
                saveBtn.disabled = false;
            }
        });
    }
    
    // Close modal when clicking outside
    window.onclick = function(event) {
        const modal = document.getElementById('editHallOfFameModal');
        if (event.target === modal) {
            closeEditHallOfFameModal();
        }
    }
});

// Drag and drop functionality
function setupDragAndDrop(input, preview) {
    const dropZone = input.parentElement;
    
    // Prevent default drag behaviors
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, preventDefaults, false);
    });
    
    // Highlight drop zone when item is dragged over it
    ['dragenter', 'dragover'].forEach(eventName => {
        dropZone.addEventListener(eventName, highlight, false);
    });
    
    ['dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, unhighlight, false);
    });
    
    // Handle dropped files
    dropZone.addEventListener('drop', function(e) {
        const dt = e.dataTransfer;
        const files = dt.files;
        
        if (files.length > 0) {
            const file = files[0];
            if (file.type.startsWith('image/')) {
                input.files = files;
                
                const reader = new FileReader();
                reader.onload = function(e) {
                    preview.querySelector('img').src = e.target.result;
                    preview.style.display = 'block';
                };
                reader.readAsDataURL(file);
            }
        }
    }, false);
}

function preventDefaults(e) {
    e.preventDefault();
    e.stopPropagation();
}

function highlight(e) {
    e.target.parentElement.classList.add('drag-over');
}

function unhighlight(e) {
    e.target.parentElement.classList.remove('drag-over');
}

// Resend Contender Email
async function resendContenderEmail(contenderId) {
    
    
    if (!confirm('Are you sure you want to resend an email to this contender?')) return;
    
    const token = localStorage.getItem('adminToken');
    
    try {
        // Show loading state
        const originalText = event.target.textContent;
        event.target.textContent = '...';
        event.target.disabled = true;
        
        const apiUrl = `${API_BASE_URL}/admin/contenders/${contenderId}/resend-email`;
        
        
        
        const response = await fetch(apiUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });
        
        
        
        
        const result = await response.json();
        
        
        if (result.success) {
            alert('✅ Email sent to contender successfully!');
            
        } else {
            alert('❌ Error sending email: ' + (result.error || result.message || 'Unknown error'));
            console.error('Email send error:', result);
        }
        
    } catch (error) {
        console.error('Error resending contender email:', error);
        alert('❌ Error sending email. Please try again.');
    } finally {
        // Reset button state
        event.target.textContent = '📧';
        event.target.disabled = false;
    }
}

// Resend Hall of Fame Email
async function resendHallOfFameEmail(entryId) {
    if (!confirm('Are you sure you want to resend the Hall of Fame notification email for this entry?')) return;
    
    const token = localStorage.getItem('adminToken');
    
    try {
        // Show loading state
        const originalText = event.target.textContent;
        event.target.textContent = '...';
        event.target.disabled = true;
        
        const response = await fetch(`${API_BASE_URL}/admin/hall-of-fame/${entryId}/resend-email`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        });
        
        const result = await response.json();
        
        if (result.success) {
            alert('✅ Hall of Fame email sent successfully!');
            
        } else {
            alert('❌ Error sending email: ' + (result.error || result.message || 'Unknown error'));
            console.error('Email send error:', result);
        }
        
    } catch (error) {
        console.error('Error resending Hall of Fame email:', error);
        alert('❌ Error sending email. Please try again.');
    } finally {
        // Reset button state
        event.target.textContent = '📧';
        event.target.disabled = false;
    }
}

// Hall of Fame User Type Functions
function toggleUserType() {
    const userType = document.querySelector('input[name="userType"]:checked').value;
    const existingUserSection = document.getElementById('existingUserSection');
    const playerNameField = document.getElementById('hofPlayerName');
    const emailField = document.getElementById('hofEmail');
    const phoneField = document.getElementById('hofPhone');
    
    if (userType === 'existing') {
        existingUserSection.style.display = 'block';
        loadExistingUsers();
        // Make personal fields read-only for existing users
        playerNameField.readOnly = true;
        emailField.readOnly = true;
        phoneField.readOnly = true;
    } else {
        existingUserSection.style.display = 'none';
        // Make fields editable for new users
        playerNameField.readOnly = false;
        emailField.readOnly = false;
        phoneField.readOnly = false;
        // Clear existing user selection
        document.getElementById('existingUserSelect').value = '';
        playerNameField.dataset.profileId = '';
    }
}

async function loadExistingUsers() {
    const select = document.getElementById('existingUserSelect');
    const token = localStorage.getItem('adminToken');
    
    try {
        const response = await fetch(`${API_BASE_URL}/admin/hall-of-fame-web/list`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        const result = await response.json();
        
        if (result.success && Array.isArray(result.data)) {
            // Clear existing options except the first one
            select.innerHTML = '<option value="">-- Choose existing user --</option>';
            
            // Group users by player_name and collect their data
            const userMap = new Map();
            
            result.data.forEach(entry => {
                const key = entry.player_name.toLowerCase();
                if (!userMap.has(key)) {
                    userMap.set(key, {
                        player_name: entry.player_name,
                        email: entry.email || '',
                        phone: entry.phone || '',
                        player_image: entry.player_image || '',
                        profile_id: entry.profile_id || '',
                        wins: []
                    });
                }
                
                // Update player_image if this entry has one and we don't have one yet
                if (entry.player_image && !userMap.get(key).player_image) {
                    userMap.get(key).player_image = entry.player_image;
                }
                
                userMap.get(key).wins.push({
                    id: entry.id,
                    team_name: entry.team_name,
                    season: entry.season,
                    team_logo: entry.team_logo,
                    league: entry.league
                });
            });
            
            // Add options to select
            userMap.forEach((userData, key) => {
                const option = document.createElement('option');
                option.value = JSON.stringify(userData);
                option.textContent = userData.player_name;
                select.appendChild(option);
            });
        } else {
            console.error('Invalid response format:', result);
        }
    } catch (error) {
        console.error('Error loading existing users:', error);
    }
}

function loadExistingUserData() {
    const select = document.getElementById('existingUserSelect');
    const selectedValue = select.value;
    
    if (!selectedValue) {
        // Clear fields if no user selected
        document.getElementById('hofPlayerName').value = '';
        document.getElementById('hofPlayerName').dataset.profileId = '';
        document.getElementById('hofEmail').value = '';
        document.getElementById('hofPhone').value = '';
        return;
    }
    
    try {
        const userData = JSON.parse(selectedValue);
        
        // Populate form with existing user data
        document.getElementById('hofPlayerName').value = userData.player_name || '';
        document.getElementById('hofPlayerName').dataset.profileId = userData.profile_id || '';
        document.getElementById('hofEmail').value = userData.email || '';
        document.getElementById('hofPhone').value = userData.phone || '';
        
        // Show player image if exists
        if (userData.player_image) {
            const preview = document.getElementById('playerImagePreview');
            preview.querySelector('img').src = userData.player_image;
            preview.style.display = 'block';
        } else {
            document.getElementById('playerImagePreview').style.display = 'none';
        }
        
        // Clear team-related fields for new entry
        document.getElementById('hofLeague').value = '';
        document.getElementById('hofTeam').value = '';
        document.getElementById('hofSeason').value = '';
        
        // Clear file inputs
        document.getElementById('hofTeamLogo').value = '';
        
        // Hide team logo preview
        document.getElementById('teamLogoPreview').style.display = 'none';
        
    } catch (error) {
        console.error('Error parsing user data:', error);
    }
}
