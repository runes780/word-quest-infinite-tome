import { expect, test } from 'playwright/test';

const CONTROLLED_ANSWERS = [
    'peaceful',
    'library',
    'walks',
    'visited',
    'at',
    'Mia',
    'It may rain.'
];
const CONTROLLED_DISTRACTORS = [
    'noisy',
    'crowded',
    'hurried',
    'garden',
    'market',
    'station',
    'walk',
    'walked',
    'walking'
];

async function answerCurrentControlledItem(page: import('playwright/test').Page) {
    const confidence = page.getByRole('button', { name: 'Not sure', exact: true });
    if (await confidence.count() > 0 && await confidence.first().isVisible()) {
        await confidence.first().click();
    }
    for (const answer of CONTROLLED_ANSWERS) {
        const option = page.getByRole('button', { name: answer, exact: true });
        if (await option.count() > 0 && await option.first().isVisible()) {
            await option.first().click();
            await expect(page.getByRole('button', { name: 'Next Level' })).toBeVisible();
            return;
        }
    }
    const textInput = page.locator('input[type="text"]:visible');
    if (await textInput.count() > 0) {
        const question = (await page.locator('h3').first().textContent()) || '';
        const answer = controlledAnswerForQuestion(question);
        await textInput.fill(answer);
        await page.getByRole('button', { name: 'Submit Answer' }).click();
        await expect(page.getByRole('button', { name: 'Next Level' })).toBeVisible();
        return;
    }
    throw new Error('No reviewed controlled answer was visible.');
}

function controlledAnswerForQuestion(question: string) {
    if (/calm/i.test(question)) return 'peaceful';
    if (/library|blue book/i.test(question)) return 'library';
    if (/walk|routine/i.test(question)) return 'walks';
    if (/yesterday|visited|past event/i.test(question)) return 'visited';
    if (/o’clock|clock time/i.test(question)) return 'at';
    if (/\bShe\b|refer to/i.test(question)) return 'Mia';
    if (/umbrella|cloud/i.test(question)) return 'It may rain.';
    throw new Error(`No controlled answer mapping for: ${question}`);
}

async function answerCurrentControlledItemIncorrectly(page: import('playwright/test').Page) {
    for (const answer of CONTROLLED_DISTRACTORS) {
        const option = page.getByRole('button', { name: answer, exact: true });
        if (await option.count() > 0 && await option.first().isVisible()) {
            await option.first().click();
            await expect(page.getByRole('button', { name: 'Next Level' })).toBeVisible();
            return;
        }
    }
    throw new Error('No reviewed controlled distractor was visible.');
}

async function runEventCount(page: import('playwright/test').Page) {
    return page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open('WordQuestDB');
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        const rows = await new Promise<Array<{ learningRunId?: string; learningRunNodeId?: string }>>((resolve, reject) => {
            const request = db.transaction('learningEvents', 'readonly').objectStore('learningEvents').getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        db.close();
        return rows.filter((row) => row.learningRunId && row.learningRunNodeId).length;
    });
}

test('cold start enters a mobile-safe local evidence expedition without AI settings', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => {
        localStorage.setItem('word-quest-settings', JSON.stringify({
            state: {
                apiKey: '',
                apiProvider: 'deepseek',
                model: 'deepseek-v4-flash',
                language: 'en',
                theme: 'light',
                soundEnabled: false,
                ttsEnabled: false
            },
            version: 1
        }));
    });

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/demo');

    await expect(page.getByRole('dialog', { name: 'Settings' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Local practice is ready' })).toBeVisible();
    await expect(page.getByText(/nothing is sent to an AI provider/i)).toBeVisible();

    await page.getByRole('button', { name: 'Start local quest' }).click();

    await expect(page.getByRole('heading', { name: 'Choose your opening', level: 2 })).toBeVisible();
    const routeChoices = page.getByRole('button', { name: /Choose route:/ });
    await expect(routeChoices).toHaveCount(2);
    await expect(page.getByText('Evidence boundary').first()).toBeVisible();
    for (const routeChoice of await routeChoices.all()) {
        const box = await routeChoice.boundingBox();
        expect(box?.height || 0).toBeGreaterThanOrEqual(44);
        expect(box?.width || 0).toBeGreaterThanOrEqual(44);
    }
    await expect.poll(() => routeChoices.first().evaluate((element) => {
        const duration = getComputedStyle(element).transitionDuration.trim();
        return duration.endsWith('ms')
            ? Number.parseFloat(duration)
            : Number.parseFloat(duration) * 1000;
    })).toBeLessThanOrEqual(1);
    await expect.poll(() => page.evaluate(() => {
        const snapshot = localStorage.getItem('word-quest-learning-run');
        return Boolean(snapshot && !/student|guardian|school|apiKey|questionText/i.test(snapshot));
    })).toBe(true);
    await expect.poll(() => page.evaluate(() =>
        document.documentElement.scrollWidth <= document.documentElement.clientWidth
    )).toBe(true);

    await page.setViewportSize({ width: 812, height: 375 });
    await expect.poll(() => page.evaluate(() =>
        document.documentElement.scrollWidth <= document.documentElement.clientWidth
    )).toBe(true);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.evaluate(() => {
        document.documentElement.style.fontSize = '20px';
    });
    await expect.poll(() => page.evaluate(() =>
        document.documentElement.scrollWidth <= document.documentElement.clientWidth
    )).toBe(true);
    await page.evaluate(() => {
        document.documentElement.style.removeProperty('font-size');
    });

    await routeChoices.first().click();

    await expect(page.getByText('Evidence Expedition encounter')).toBeVisible();
    await page.reload();
    await expect(page.getByText('Encounter selected')).toBeVisible();
    await page.getByRole('button', { name: 'Resume selected encounter' }).click();
    await expect(page.getByText('Evidence Expedition encounter')).toBeVisible();
    await expect(page.locator('h3').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start voice answer' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Merchant:/ })).toHaveCount(0);
    await expect(page.getByText(/does not cost health or gold/i)).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);

    await answerCurrentControlledItem(page);

    const result = page.getByRole('status');
    await expect(result).toContainText(/Correct answer/i);
    await expect(result).toBeInViewport();
    await expect(page.getByRole('button', { name: 'Next Level' })).toBeInViewport();
});

test('three-stage expedition preserves repair and ends with honest evidence', async ({ page }) => {
    test.setTimeout(60_000);
    await page.addInitScript(() => {
        localStorage.setItem('word-quest-settings', JSON.stringify({
            state: {
                apiKey: '',
                apiProvider: 'deepseek',
                model: 'deepseek-v4-flash',
                language: 'en',
                theme: 'light',
                soundEnabled: false,
                ttsEnabled: false
            },
            version: 1
        }));
        localStorage.removeItem('word-quest-learning-run');
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/demo');

    await page.getByRole('button', { name: 'Start local quest' }).click();
    await page.getByRole('button', { name: /Choose route:/ }).first().click();

    await answerCurrentControlledItemIncorrectly(page);
    await expect(page.getByRole('status')).toContainText(/same-pattern repair question has been added next/i);
    await page.getByRole('button', { name: 'Next Level' }).click();
    await answerCurrentControlledItem(page);
    await page.getByRole('button', { name: 'Next Level' }).click();

    await expect(page.getByRole('heading', { name: 'Encounter complete' })).toBeVisible();
    await page.getByRole('button', { name: 'Choose next strategy' }).click();
    await expect(page.getByRole('heading', { name: 'Choose how you want to learn next' })).toBeVisible();
    await page.getByRole('button').filter({
        hasText: /Reflection Kit|Recall Compass|Spacing Map/
    }).first().click();

    await expect(page.getByRole('heading', { name: 'Adapt the route', level: 2 })).toBeVisible();
    await expect(page.getByText('Error repair').first()).toBeVisible();
    await page.getByRole('button', { name: /Choose route:/ }).first().click();
    await answerCurrentControlledItem(page);
    await page.getByRole('button', { name: 'Next Level' }).click();

    await expect(page.getByRole('button', { name: 'Return to expedition map' })).toBeVisible();
    await page.getByRole('button', { name: 'Return to expedition map' }).click();
    await expect(page.getByRole('heading', { name: 'Evidence checkpoint', level: 2 })).toBeVisible();
    await page.getByRole('button', { name: /Choose route:/ }).first().click();
    await answerCurrentControlledItem(page);
    await page.getByRole('button', { name: 'Next Level' }).click();

    await expect(page.getByRole('button', { name: 'Save evidence and finish expedition' })).toBeVisible();
    await expect(page.getByText(/Mastery still requires qualified independent/i)).toBeVisible();
    await expect.poll(() => runEventCount(page), { timeout: 10_000 }).toBeGreaterThanOrEqual(4);
    await page.getByRole('button', { name: 'Save evidence and finish expedition' }).click();

    await expect(page.getByText('Today\'s Learning Path')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start Evidence Expedition' })).toBeVisible();
    await expect.poll(() => page.evaluate(() =>
        document.documentElement.scrollWidth <= document.documentElement.clientWidth
    )).toBe(true);
});
