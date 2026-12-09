(function (global) {
    const WIDTH = 1080;
    const GOLD = '#f2cc70';
    const FONT = '"Segoe UI", Arial, sans-serif';
    let winnerWorkflowState = null;
    let winnerWorkflowBound = false;

    function setStatus(element, message) {
        if (element) element.textContent = message;
    }

    function getToken() {
        const token = localStorage.getItem('adminToken');
        if (!token) throw new Error('Log in as an admin to download event posters.');
        return token;
    }

    async function readJson(response, fallbackMessage) {
        const result = await response.json();
        if (!response.ok || !result.success) {
            throw new Error(result.error || fallbackMessage);
        }
        return result.data;
    }

    function loadImage(source) {
        return new Promise((resolve, reject) => {
            if (!source) return resolve(null);
            const image = new Image();
            image.crossOrigin = 'anonymous';
            image.onload = () => resolve(image);
            image.onerror = () => resolve(null);
            image.src = source;
            if (image.complete && image.naturalWidth) resolve(image);
        });
    }

    function roundRect(context, x, y, width, height, radius) {
        const r = Math.min(radius, width / 2, height / 2);
        context.beginPath();
        context.moveTo(x + r, y);
        context.arcTo(x + width, y, x + width, y + height, r);
        context.arcTo(x + width, y + height, x, y + height, r);
        context.arcTo(x, y + height, x, y, r);
        context.arcTo(x, y, x + width, y, r);
        context.closePath();
    }

    function drawCover(context, image, x, y, width, height) {
        const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
        const sourceWidth = width / scale;
        const sourceHeight = height / scale;
        context.drawImage(
            image,
            (image.naturalWidth - sourceWidth) / 2,
            (image.naturalHeight - sourceHeight) / 2,
            sourceWidth,
            sourceHeight,
            x,
            y,
            width,
            height
        );
    }

    function drawInitials(context, name, x, y, size) {
        const gradient = context.createLinearGradient(x, y, x + size, y + size);
        gradient.addColorStop(0, '#7354c9');
        gradient.addColorStop(1, '#c58a27');
        context.fillStyle = gradient;
        context.fillRect(x, y, size, size);
        context.fillStyle = '#fff';
        context.font = `bold ${Math.round(size * 0.3)}px ${FONT}`;
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(String(name || '?').trim().slice(0, 2).toUpperCase(), x + size / 2, y + size / 2);
    }

    function drawBackground(context, height, image) {
        if (image) {
            drawCover(context, image, 0, 0, WIDTH, height);
        } else {
            const gradient = context.createLinearGradient(0, 0, WIDTH, height);
            gradient.addColorStop(0, '#080913');
            gradient.addColorStop(0.52, '#17142b');
            gradient.addColorStop(1, '#080a13');
            context.fillStyle = gradient;
            context.fillRect(0, 0, WIDTH, height);
            context.strokeStyle = 'rgba(255,255,255,0.045)';
            context.lineWidth = 2;
            for (let x = -height; x < WIDTH; x += 88) {
                context.beginPath();
                context.moveTo(x, 0);
                context.lineTo(x + height, height);
                context.stroke();
            }
        }

        const shade = context.createLinearGradient(0, 0, 0, height);
        shade.addColorStop(0, 'rgba(5,7,17,0.72)');
        shade.addColorStop(0.42, 'rgba(5,7,17,0.84)');
        shade.addColorStop(1, 'rgba(5,7,17,0.96)');
        context.fillStyle = shade;
        context.fillRect(0, 0, WIDTH, height);
    }

    function drawBrand(context, logo, eventName, subtitle) {
        if (logo) context.drawImage(logo, WIDTH / 2 - 36, 34, 72, 72);
        context.textAlign = 'center';
        context.textBaseline = 'alphabetic';
        context.fillStyle = GOLD;
        context.font = `bold 21px ${FONT}`;
        context.fillText('DYNAMIC EFOOTBALL COMMUNITY', WIDTH / 2, logo ? 138 : 72);
        context.fillStyle = '#fff';
        context.font = `bold 44px ${FONT}`;
        context.fillText(String(eventName || 'Season Highlights').slice(0, 42), WIDTH / 2, logo ? 200 : 138);
        context.fillStyle = 'rgba(255,255,255,0.78)';
        context.font = `20px ${FONT}`;
        context.fillText(subtitle, WIDTH / 2, logo ? 242 : 180);
    }

    function getBreakdown(contender) {
        return (contender.points_breakdown || []).map(item => ({
            title: String(item.title || 'Points').replace(/\s*Trophy Awards?$/i, ''),
            points: Number(item.points) || 0,
            count: Number(item.count) || 0,
            type: item.type || 'award',
            isTrophy: Boolean(item.is_trophy)
        }));
    }

    function createSeasonPoster(eventName, contenders, images, background, logo) {
        const padding = 38;
        const cardWidth = WIDTH - padding * 2;
        const rows = contenders.map((contender, index) => {
            const breakdown = getBreakdown(contender);
            const achievements = breakdown.filter(item => item.isTrophy);
            const pointLines = breakdown.length;
            const rowHeight = Math.max(306, 262 + achievements.length * 31 + pointLines * 29);
            return { contender, index, breakdown, achievements, rowHeight };
        });
        const headerHeight = 292;
        const footerHeight = 112;
        const gap = 20;
        const height = headerHeight + rows.reduce((total, row) => total + row.rowHeight, 0) +
            Math.max(0, rows.length - 1) * gap + footerHeight;
        if (height > 24000) throw new Error('This event has too much data for one poster image.');

        const canvas = document.createElement('canvas');
        canvas.width = WIDTH;
        canvas.height = height;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Your browser could not create the poster image.');
        drawBackground(context, height, background);
        drawBrand(context, logo, eventName, `${contenders.length} CONTENDER${contenders.length === 1 ? '' : 'S'} • SEASON SUMMARY`);

        let y = headerHeight;
        for (const row of rows) {
            const { contender, index, breakdown, achievements, rowHeight } = row;
            const x = padding;
            context.save();
            roundRect(context, x, y, cardWidth, rowHeight, 22);
            context.fillStyle = 'rgba(10,12,24,0.9)';
            context.fill();
            context.strokeStyle = index === 0 ? 'rgba(242,204,112,0.88)' : 'rgba(255,255,255,0.24)';
            context.lineWidth = index === 0 ? 3 : 2;
            context.stroke();

            const photoSize = 174;
            const photoX = x + 24;
            const photoY = y + 24;
            roundRect(context, photoX, photoY, photoSize, photoSize, 18);
            context.save();
            context.clip();
            if (images[index]) drawCover(context, images[index], photoX, photoY, photoSize, photoSize);
            else drawInitials(context, contender.name, photoX, photoY, photoSize);
            context.restore();

            const detailsX = photoX + photoSize + 26;
            const totalX = x + cardWidth - 180;
            context.textAlign = 'left';
            context.fillStyle = '#fff';
            context.font = `bold 34px ${FONT}`;
            context.fillText(String(contender.name || 'Contender'), detailsX, y + 55, totalX - detailsX - 24);
            context.fillStyle = 'rgba(255,255,255,0.72)';
            context.font = `19px ${FONT}`;
            context.fillText([contender.class, contender.country].filter(Boolean).join(' • ') || 'Season contender', detailsX, y + 88, totalX - detailsX - 24);

            roundRect(context, totalX, y + 22, 156, 76, 14);
            context.fillStyle = 'rgba(242,204,112,0.16)';
            context.fill();
            context.strokeStyle = 'rgba(242,204,112,0.62)';
            context.stroke();
            context.textAlign = 'center';
            context.fillStyle = GOLD;
            context.font = `bold 14px ${FONT}`;
            context.fillText('TOTAL POINTS', totalX + 78, y + 48);
            context.fillStyle = '#fff';
            context.font = `bold 28px ${FONT}`;
            context.fillText(Number(contender.total_points || 0).toLocaleString(), totalX + 78, y + 81);

            let lineY = y + 132;
            context.textAlign = 'left';
            context.fillStyle = GOLD;
            context.font = `bold 17px ${FONT}`;
            context.fillText('TROPHY ACHIEVEMENTS', detailsX, lineY);
            lineY += 27;
            context.fillStyle = 'rgba(255,255,255,0.92)';
            context.font = `18px ${FONT}`;
            const trophyLabels = achievements.map(item => `${item.title} × ${item.count}`);
            if (!trophyLabels.length) {
                context.fillText('No trophy achievements recorded', detailsX, lineY, cardWidth - (detailsX - x) - 30);
                lineY += 27;
            } else {
                trophyLabels.forEach(label => {
                    context.fillText(label, detailsX, lineY, cardWidth - (detailsX - x) - 30);
                    lineY += 28;
                });
            }

            lineY += 4;
            context.fillStyle = GOLD;
            context.font = `bold 17px ${FONT}`;
            context.fillText('POINTS BREAKDOWN', detailsX, lineY);
            lineY += 26;
            context.fillStyle = 'rgba(255,255,255,0.88)';
            context.font = `17px ${FONT}`;
            if (!breakdown.length) {
                context.fillText('No point records', detailsX, lineY, cardWidth - (detailsX - x) - 30);
            } else {
                breakdown.forEach(item => {
                    const countLabel = item.type === 'vote'
                        ? `${item.count} vote${item.count === 1 ? '' : 's'}`
                        : `${item.count} award${item.count === 1 ? '' : 's'}`;
                    context.fillText(
                        `${item.title} • ${countLabel} • ${item.points.toLocaleString()} pts`,
                        detailsX,
                        lineY,
                        cardWidth - (detailsX - x) - 30
                    );
                    lineY += 27;
                });
            }
            context.restore();
            y += rowHeight + gap;
        }

        context.textAlign = 'center';
        context.fillStyle = GOLD;
        context.font = `bold 20px ${FONT}`;
        context.fillText('DYNAMIC EFOOTBALL COMMUNITY', WIDTH / 2, height - 58);
        context.fillStyle = 'rgba(255,255,255,0.68)';
        context.font = `16px ${FONT}`;
        context.fillText('Season poster • Admin download', WIDTH / 2, height - 30);
        return canvas;
    }

    function createPublicTrophyPoster(eventName, contenders, images, trophiesByContender, logo) {
        const padding = 38;
        const cardWidth = WIDTH - padding * 2;
        const rows = contenders.map((contender, index) => {
            const trophies = trophiesByContender.get(contender.id) || [];
            return {
                contender,
                index,
                trophies,
                rowHeight: Math.max(270, 222 + Math.max(1, trophies.length) * 32)
            };
        });
        const headerHeight = 282;
        const footerHeight = 108;
        const gap = 20;
        const height = headerHeight + rows.reduce((total, row) => total + row.rowHeight, 0) +
            Math.max(0, rows.length - 1) * gap + footerHeight;
        if (height > 24000) throw new Error('This event has too many trophy records for one poster image.');

        const canvas = document.createElement('canvas');
        canvas.width = WIDTH;
        canvas.height = height;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Your browser could not create the trophy poster image.');
        drawBackground(context, height, null);
        drawBrand(context, logo, eventName, 'ALL CONTENDERS • TROPHIES ONLY • NO POINTS');

        let y = headerHeight;
        for (const row of rows) {
            const { contender, index, trophies, rowHeight } = row;
            const x = padding;
            context.save();
            roundRect(context, x, y, cardWidth, rowHeight, 22);
            context.fillStyle = 'rgba(10,12,24,0.9)';
            context.fill();
            context.strokeStyle = index === 0 ? 'rgba(242,204,112,0.88)' : 'rgba(255,255,255,0.24)';
            context.lineWidth = index === 0 ? 3 : 2;
            context.stroke();

            const photoSize = 164;
            const photoX = x + 24;
            const photoY = y + 24;
            roundRect(context, photoX, photoY, photoSize, photoSize, 18);
            context.save();
            context.clip();
            if (images[index]) drawCover(context, images[index], photoX, photoY, photoSize, photoSize);
            else drawInitials(context, contender.name, photoX, photoY, photoSize);
            context.restore();

            const detailsX = photoX + photoSize + 26;
            const countX = x + cardWidth - 180;
            context.textAlign = 'left';
            context.fillStyle = '#fff';
            context.font = `bold 34px ${FONT}`;
            context.fillText(String(contender.name || 'Contender'), detailsX, y + 56, countX - detailsX - 24);
            context.fillStyle = 'rgba(255,255,255,0.72)';
            context.font = `19px ${FONT}`;
            context.fillText([contender.class, contender.country].filter(Boolean).join(' • ') || 'Event contender', detailsX, y + 88, countX - detailsX - 24);

            roundRect(context, countX, y + 24, 156, 74, 14);
            context.fillStyle = 'rgba(242,204,112,0.16)';
            context.fill();
            context.strokeStyle = 'rgba(242,204,112,0.62)';
            context.stroke();
            context.textAlign = 'center';
            context.fillStyle = GOLD;
            context.font = `bold 13px ${FONT}`;
            context.fillText('TROPHIES WON', countX + 78, y + 49);
            context.fillStyle = '#fff';
            context.font = `bold 28px ${FONT}`;
            context.fillText(String(trophies.length), countX + 78, y + 81);

            let trophyY = y + 133;
            context.textAlign = 'left';
            context.fillStyle = GOLD;
            context.font = `bold 17px ${FONT}`;
            context.fillText('TROPHY ACHIEVEMENTS', detailsX, trophyY);
            trophyY += 29;
            context.fillStyle = 'rgba(255,255,255,0.92)';
            context.font = `18px ${FONT}`;
            if (!trophies.length) {
                context.fillText('No trophy achievements recorded', detailsX, trophyY, cardWidth - (detailsX - x) - 30);
            } else {
                trophies.forEach(trophy => {
                    const label = [
                        trophy.team_name,
                        trophy.category,
                        trophy.season ? `Season ${trophy.season}` : ''
                    ].filter(Boolean).join(' • ');
                    context.fillText(`🏆 ${label || 'Trophy'}`, detailsX, trophyY, cardWidth - (detailsX - x) - 30);
                    trophyY += 32;
                });
            }
            context.restore();
            y += rowHeight + gap;
        }

        context.textAlign = 'center';
        context.fillStyle = GOLD;
        context.font = `bold 20px ${FONT}`;
        context.fillText('DYNAMIC EFOOTBALL COMMUNITY', WIDTH / 2, height - 58);
        context.fillStyle = 'rgba(255,255,255,0.68)';
        context.font = `16px ${FONT}`;
        context.fillText('Public trophy poster • No point totals', WIDTH / 2, height - 30);
        return canvas;
    }

    function createWinnerPoster(eventInfo, winner, originalImage, trophies, logo) {
        const heroHeight = 1180;
        const trophyStartY = heroHeight + 170;
        const trophyRows = Math.max(1, trophies.length);
        const height = trophyStartY + trophyRows * 58 + 110;
        const canvas = document.createElement('canvas');
        canvas.width = WIDTH;
        canvas.height = height;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Your browser could not create the winner poster.');

        drawBackground(context, height, null);
        context.save();
        context.globalAlpha = 0.1;
        if (logo) context.drawImage(logo, WIDTH / 2 - 270, 350, 540, 540);
        context.restore();

        if (logo) context.drawImage(logo, WIDTH / 2 - 42, 30, 84, 84);
        context.textAlign = 'center';
        context.fillStyle = GOLD;
        context.font = `bold 21px ${FONT}`;
        context.fillText('DYNAMIC EFOOTBALL COMMUNITY', WIDTH / 2, 145);
        context.fillStyle = '#fff';
        context.font = `bold 48px ${FONT}`;
        context.fillText("BALLON D'OR WINNER", WIDTH / 2, 215);
        context.font = `22px ${FONT}`;
        context.fillStyle = 'rgba(255,255,255,0.9)';
        context.fillText(`${eventInfo.name || 'Official Winner'} · ${eventInfo.year || ''}`.slice(0, 56), WIDTH / 2, 255);

        const photoX = 155;
        const photoY = 295;
        const photoWidth = 770;
        const photoHeight = 700;
        context.save();
        roundRect(context, photoX - 7, photoY - 7, photoWidth + 14, photoHeight + 14, 26);
        context.fillStyle = 'rgba(242,204,112,0.2)';
        context.fill();
        context.strokeStyle = 'rgba(242,204,112,0.9)';
        context.lineWidth = 3;
        context.stroke();
        roundRect(context, photoX, photoY, photoWidth, photoHeight, 20);
        context.clip();
        drawCover(context, originalImage, photoX, photoY, photoWidth, photoHeight);
        context.restore();

        context.textAlign = 'center';
        context.fillStyle = '#fff';
        context.font = `bold 46px ${FONT}`;
        context.fillText(String(winner.name || 'Winner'), WIDTH / 2, 1060, 940);

        context.fillStyle = 'rgba(10,12,24,0.88)';
        context.fillRect(0, heroHeight, WIDTH, height - heroHeight);
        context.textAlign = 'left';
        context.fillStyle = GOLD;
        context.font = `bold 25px ${FONT}`;
        context.fillText(`TROPHIES WON · ${trophies.length}`, 72, heroHeight + 78);

        context.fillStyle = 'rgba(255,255,255,0.94)';
        context.font = `21px ${FONT}`;
        const trophyLines = trophies.length
            ? trophies.map(trophy => [
                trophy.category,
                trophy.team_name,
                trophy.season ? `Season ${trophy.season}` : ''
            ].filter(Boolean).join(' · ') || 'Trophy achievement')
            : ['No trophy achievements recorded for this event'];
        trophyLines.forEach((line, index) => {
            const trophyY = trophyStartY + index * 58;
            context.fillStyle = GOLD;
            context.fillText('🏆', 76, trophyY);
            context.fillStyle = 'rgba(255,255,255,0.94)';
            context.fillText(line, 118, trophyY, WIDTH - 190);
        });

        context.fillStyle = GOLD;
        context.textAlign = 'center';
        context.font = `bold 17px ${FONT}`;
        context.fillText('DYNAMIC EFOOTBALL COMMUNITY', WIDTH / 2, height - 32);
        return canvas;
    }

    async function waitForGeneration(url, token, statusElement, resultKey, waitingMessage) {
        const deadline = Date.now() + 20 * 60 * 1000;
        while (Date.now() < deadline) {
            await new Promise(resolve => setTimeout(resolve, 7000));
            const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
            const result = await readJson(response, 'Could not check AI generation progress.');
            if (result.status === 'completed' && result[resultKey]) {
                return loadImage(result[resultKey]);
            }
            if (result.status !== 'pending') throw new Error('AI generation returned an unexpected status.');
            const waitTime = Number(result.waitTime);
            setStatus(
                statusElement,
                Number.isFinite(waitTime) && waitTime > 0
                    ? `${waitingMessage} Estimated wait: about ${Math.ceil(waitTime / 60)} min…`
                    : `${waitingMessage} Waiting in the community queue…`
            );
        }
        throw new Error('AI generation is taking too long. Please try again later.');
    }

    function bindWinnerPosterWorkflow() {
        if (winnerWorkflowBound) return;
        const modal = document.getElementById('winnerPosterWorkflow');
        if (!modal) return;
        winnerWorkflowBound = true;

        document.getElementById('winnerPosterCloseBtn')?.addEventListener('click', closeWinnerPosterWorkflow);
        modal.addEventListener('click', event => {
            if (event.target === modal) closeWinnerPosterWorkflow();
        });
        document.getElementById('winnerPosterDownloadBtn')?.addEventListener('click', downloadWinnerPoster);
        document.getElementById('winnerPosterOriginalDownloadBtn')?.addEventListener('click', downloadOriginalWinnerPhoto);
    }

    function closeWinnerPosterWorkflow() {
        if (winnerWorkflowState?.busy) return;
        const modal = document.getElementById('winnerPosterWorkflow');
        if (modal) modal.hidden = true;
        if (winnerWorkflowState?.posterUrl) URL.revokeObjectURL(winnerWorkflowState.posterUrl);
        winnerWorkflowState = null;
    }

    async function openWinnerPosterWorkflow(eventId) {
        const modal = document.getElementById('winnerPosterWorkflow');
        if (!modal) throw new Error('The winner poster is not available on this page.');
        bindWinnerPosterWorkflow();
        if (winnerWorkflowState?.posterUrl) URL.revokeObjectURL(winnerWorkflowState.posterUrl);

        const token = getToken();
        const headers = { Authorization: `Bearer ${token}` };
        const details = document.getElementById('winnerPosterDetails');
        const status = document.getElementById('winnerPosterWorkflowStatus');
        const originalPreview = document.getElementById('winnerPosterOriginalPreview');
        const originalPlaceholder = document.getElementById('winnerPosterOriginalPlaceholder');
        const posterPlaceholder = document.getElementById('winnerPosterFinalPlaceholder');
        const posterImage = document.getElementById('winnerPosterFinalImage');
        const downloadButton = document.getElementById('winnerPosterDownloadBtn');
        const originalDownloadButton = document.getElementById('winnerPosterOriginalDownloadBtn');

        winnerWorkflowState = { eventId, busy: true };
        modal.hidden = false;
        document.getElementById('winnerPosterCloseBtn').disabled = true;
        modal.focus();
        details.textContent = 'Loading announced winner…';
        setStatus(status, 'Loading the announced winner, original photo, and event trophy achievements…');
        originalPreview.hidden = true;
        originalPreview.removeAttribute('src');
        originalPlaceholder.hidden = false;
        originalPlaceholder.textContent = 'Loading official winner photo…';
        posterImage.hidden = true;
        posterImage.removeAttribute('src');
        posterPlaceholder.hidden = false;
        posterPlaceholder.textContent = 'Preparing the winner poster…';
        downloadButton.disabled = true;
        originalDownloadButton.disabled = true;

        try {
            const winnerResponse = await fetch(
                `${API_BASE_URL}/admin/poster-winner-image/events/${encodeURIComponent(eventId)}`,
                { headers }
            );
            const winnerData = await readJson(winnerResponse, 'Could not load the official event winner.');
            const winner = winnerData.winner;
            if (!winner?.id || !winner.picture) {
                throw new Error('The announced winner does not have an original contender photo.');
            }

            const [trophiesResponse, originalImage, logo] = await Promise.all([
                fetch(`${API_BASE_URL}/events/${encodeURIComponent(eventId)}/contenders/${encodeURIComponent(winner.id)}/trophies`),
                loadImage(winner.picture),
                loadImage(new URL('assets/images/sitelogo.png', window.location.href).href)
            ]);
            const trophyData = await readJson(trophiesResponse, 'Could not load the winner’s event trophies.');
            if (trophyData.contender_id !== winner.id || !Array.isArray(trophyData.trophies)) {
                throw new Error('The event trophy response was invalid.');
            }
            if (!originalImage) throw new Error('Could not load the official winner photo.');
            if (!logo) throw new Error('Could not load the community logo for the poster.');

            const event = winnerData.event;
            const canvas = createWinnerPoster(event, winner, originalImage, trophyData.trophies, logo);
            const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
            if (!blob) throw new Error('Your browser could not export the winner poster.');

            const posterUrl = URL.createObjectURL(blob);
            winnerWorkflowState = { eventId, event, winner, blob, posterUrl, busy: false };
            document.getElementById('winnerPosterCloseBtn').disabled = false;
            details.textContent = `${winner.name} · ${event.name} · ${event.year}`;
            originalPreview.src = winner.picture;
            originalPreview.alt = `Original contender photo of ${winner.name}`;
            originalPreview.hidden = false;
            originalPlaceholder.hidden = true;
            posterImage.src = posterUrl;
            posterImage.hidden = false;
            posterPlaceholder.hidden = true;
            downloadButton.disabled = false;
            originalDownloadButton.disabled = false;
            setStatus(status, `${trophyData.trophies.length} event trophy achievement${trophyData.trophies.length === 1 ? '' : 's'} included. Preview and download are ready.`);
        } catch (error) {
            winnerWorkflowState = null;
            document.getElementById('winnerPosterCloseBtn').disabled = false;
            details.textContent = 'Could not load an announced winner.';
            originalPlaceholder.textContent = 'The official winner photo or poster data is unavailable.';
            posterPlaceholder.textContent = 'The poster could not be prepared.';
            setStatus(status, error.message || 'Could not create the winner poster.');
        }
    }

    function downloadWinnerPoster() {
        const state = winnerWorkflowState;
        if (!state?.blob) return;
        const link = document.createElement('a');
        const safeEventName = String(state.event.name || 'season')
            .replace(/[^a-z0-9]+/gi, '-')
            .replace(/^-|-$/g, '')
            .toLowerCase();
        const safeWinnerName = String(state.winner.name || 'winner')
            .replace(/[^a-z0-9]+/gi, '-')
            .replace(/^-|-$/g, '')
            .toLowerCase();
        link.href = state.posterUrl;
        link.download = `${safeEventName || 'season'}-${safeWinnerName || 'winner'}-winner-poster.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
    }

    async function downloadOriginalWinnerPhoto() {
        const state = winnerWorkflowState;
        if (!state?.winner) return;
        const button = document.getElementById('winnerPosterOriginalDownloadBtn');
        const status = document.getElementById('winnerPosterWorkflowStatus');
        button.disabled = true;
        try {
            const response = await fetch(
                `${API_BASE_URL}/admin/poster-winner-image/events/${encodeURIComponent(state.eventId)}/photo`,
                { headers: { Authorization: `Bearer ${getToken()}` } }
            );
            if (!response.ok) {
                const result = await response.json();
                throw new Error(result.error || 'Could not download the original winner photo.');
            }
            const imageBlob = await response.blob();
            const imageUrl = URL.createObjectURL(imageBlob);
            const link = document.createElement('a');
            link.href = imageUrl;
            const extension = imageBlob.type === 'image/jpeg' ? 'jpg' : imageBlob.type === 'image/webp' ? 'webp' : 'png';
            link.download = `${String(state.winner.name || 'winner').replace(/[^a-z0-9._-]+/gi, '-')}-original-contender-photo.${extension}`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(imageUrl), 1000);
            setStatus(status, 'Original contender photo downloaded.');
        } catch (error) {
            setStatus(status, error.message || 'Could not download the original winner photo.');
        } finally {
            button.disabled = false;
        }
    }

    async function generateAiBackground(token, statusElement) {
        const response = await fetch(`${API_BASE_URL}/admin/poster-background/generations`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` }
        });
        const generation = await readJson(response, 'Could not start the AI poster background.');
        return waitForGeneration(
            `${API_BASE_URL}/admin/poster-background/generations/${encodeURIComponent(generation.id)}`,
            token,
            statusElement,
            'background',
            'AI is creating the stadium background.'
        );
    }

    async function downloadEventPoster(options) {
        const { eventId, mode, type, statusElement } = options;
        if (type === 'winner') return openWinnerPosterWorkflow(eventId);
        const token = getToken();
        setStatus(statusElement, 'Loading event data and points…');

        const headers = { Authorization: `Bearer ${token}` };
        const [eventResponse, pointsResponse] = await Promise.all([
            fetch(`${API_BASE_URL}/events/${encodeURIComponent(eventId)}`, { headers }),
            fetch(`${API_BASE_URL}/events/${encodeURIComponent(eventId)}/contender-points-breakdown`, { headers })
        ]);
        const [event, pointsData] = await Promise.all([
            readJson(eventResponse, 'Could not load the selected event.'),
            readJson(pointsResponse, 'Could not load admin-only event points.')
        ]);
        if (!Array.isArray(pointsData)) throw new Error('The event points response was invalid.');

        const contenders = pointsData
            .filter(contender => contender.event_id === eventId)
            .sort((first, second) =>
                Number(second.total_points || 0) - Number(first.total_points || 0) ||
                String(first.name || '').localeCompare(String(second.name || ''))
            );
        if (!contenders.length) throw new Error('No contenders were found for this event.');

        const logoPromise = loadImage(new URL('assets/images/sitelogo.png', window.location.href).href);
        let canvas;
        let background = null;
        if (mode === 'ai') {
            setStatus(statusElement, 'Requesting an AI-generated poster background…');
            background = await generateAiBackground(token, statusElement);
            if (!background) throw new Error('Could not load the AI background.');
        }

        setStatus(statusElement, 'Loading contender photos and drawing the season poster…');
        const images = await Promise.all(contenders.map(contender => loadImage(contender.picture)));
        canvas = createSeasonPoster(event.name, contenders, images, background, await logoPromise);

        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        if (!blob) throw new Error('Your browser could not export the poster image.');
        const downloadUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const safeEventName = String(event.name || 'season').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase();
        link.href = downloadUrl;
        link.download = `${safeEventName || 'season'}-season-poster.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
        setStatus(statusElement, 'Poster downloaded. Ready to share.');
    }

    async function downloadPublicTrophyPoster(eventId, eventName, statusElement) {
        setStatus(statusElement, 'Loading contender trophy achievements…');
        const contendersResponse = await fetch(`${API_BASE_URL}/events/all-contenders?includePast=true&t=${Date.now()}`);
        const allContenders = await readJson(contendersResponse, 'Could not load event contenders.');
        const contenders = allContenders
            .filter(contender => contender.event_id === eventId)
            .map(contender => ({
                id: contender.id,
                name: contender.name,
                class: contender.class,
                country: contender.country,
                picture: contender.picture
            }));
        if (!contenders.length) throw new Error('No contenders were found for this event.');

        const trophyResults = await Promise.all(contenders.map(async contender => {
            const response = await fetch(
                `${API_BASE_URL}/events/${encodeURIComponent(eventId)}/contenders/${encodeURIComponent(contender.id)}/trophies`
            );
            const result = await readJson(response, `Could not load trophy achievements for ${contender.name || 'a contender'}.`);
            if (result.contender_id !== contender.id || !Array.isArray(result.trophies)) {
                throw new Error('The event trophy response was invalid.');
            }
            return [contender.id, result.trophies];
        }));
        const trophiesByContender = new Map(trophyResults);
        contenders.sort((first, second) =>
            (trophiesByContender.get(second.id)?.length || 0) - (trophiesByContender.get(first.id)?.length || 0) ||
            String(first.name || '').localeCompare(String(second.name || ''))
        );

        setStatus(statusElement, 'Loading contender photos and drawing the trophy-only poster…');
        const [images, logo] = await Promise.all([
            Promise.all(contenders.map(contender => loadImage(contender.picture))),
            loadImage(new URL('assets/images/sitelogo.png', window.location.href).href)
        ]);
        const canvas = createPublicTrophyPoster(eventName, contenders, images, trophiesByContender, logo);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        if (!blob) throw new Error('Your browser could not export the trophy poster image.');

        const downloadUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        const safeEventName = String(eventName || 'event').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase();
        link.href = downloadUrl;
        link.download = `${safeEventName || 'event'}-trophy-poster.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
        setStatus(statusElement, 'Trophy poster downloaded. No point totals are included.');
    }

    global.ContenderPoster = {
        downloadEventPoster,
        downloadPublicTrophyPoster,
        openWinnerPosterWorkflow
    };
})(window);
