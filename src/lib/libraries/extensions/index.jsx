import React from 'react';
import {FormattedMessage} from 'react-intl';

const makeBadgeIcon = (label, bg, accent) => (
    `data:image/svg+xml;utf8,${encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 372">
            <rect width="600" height="372" fill="${bg}"/>
            <rect x="36" y="36" width="528" height="300" rx="24" fill="${accent}" opacity="0.22"/>
            <text x="300" y="208" text-anchor="middle" fill="#ffffff"
                font-family="monospace, sans-serif" font-size="72" font-weight="bold">${label}</text>
        </svg>`
    )}`
);

const makeInsetIcon = (label, bg) => (
    `data:image/svg+xml;utf8,${encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
            <rect width="32" height="32" rx="6" fill="${bg}"/>
            <text x="16" y="20" text-anchor="middle" fill="#ffffff"
                font-family="monospace, sans-serif" font-size="11" font-weight="bold">${label}</text>
        </svg>`
    )}`
);

export default [
    {
        name: (
            <FormattedMessage
                defaultMessage="CinderGL (CinderGL.h)"
                description="Name for the 'CinderGL' extension"
                id="cinder.extension.cindergl.name"
            />
        ),
        extensionId: 'cindergl',
        iconURL: makeBadgeIcon('CinderGL', '#315ba5', '#85aaf3'),
        insetIconURL: makeInsetIcon('GL', '#315ba5'),
        description: (
            <FormattedMessage
                defaultMessage="Render Scratch project costumes independently on the stage."
                description="Description for the 'CinderGL' extension"
                id="cinder.extension.cindergl.description"
            />
        ),
        tags: ['cinder', 'graphics', 'sprites', 'cindergl'],
        supportedXcodeLanguages: ['c', 'cpp', 'objc', 'swift'],
        featured: true
    },
    {
        name: (
            <FormattedMessage
                defaultMessage="SDL (SDL.h)"
                description="Name for the 'SDL' extension"
                id="cinder.extension.sdl.name"
            />
        ),
        extensionId: 'sdl',
        iconURL: makeBadgeIcon('SDL.h', '#1b4f72', '#5dade2'),
        insetIconURL: makeInsetIcon('SDL', '#1b4f72'),
        description: (
            <FormattedMessage
                defaultMessage="2D graphics, windows, and input with SDL.h."
                description="Description for the 'SDL' extension"
                id="cinder.extension.sdl.description"
            />
        ),
        tags: ['cinder', 'graphics', 'sdl'],
        supportedXcodeLanguages: ['c', 'cpp', 'objc'],
        featured: true
    },
    {
        name: (
            <FormattedMessage
                defaultMessage="raylib (raylib.h)"
                description="Name for the 'raylib' extension"
                id="cinder.extension.raylib.name"
            />
        ),
        extensionId: 'raylib',
        iconURL: makeBadgeIcon('raylib.h', '#b03a2e', '#f1948a'),
        insetIconURL: makeInsetIcon('RL', '#b03a2e'),
        description: (
            <FormattedMessage
                defaultMessage="Simple and easy-to-use game programming with raylib.h."
                description="Description for the 'raylib' extension"
                id="cinder.extension.raylib.description"
            />
        ),
        tags: ['cinder', 'graphics', 'raylib'],
        supportedXcodeLanguages: ['c', 'cpp', 'objc'],
        featured: true
    },
    {
        name: (
            <FormattedMessage
                defaultMessage="stdio (stdio.h)"
                description="Name for the 'stdio' extension"
                id="cinder.extension.stdio.name"
            />
        ),
        extensionId: 'stdio',
        iconURL: makeBadgeIcon('stdio.h', '#7d3c98', '#c39bd3'),
        insetIconURL: makeInsetIcon('IO', '#7d3c98'),
        description: (
            <FormattedMessage
                defaultMessage="Standard input, output, and file operations with stdio.h."
                description="Description for the 'stdio' extension"
                id="cinder.extension.stdio.description"
            />
        ),
        tags: ['cinder', 'standard', 'stdio'],
        supportedXcodeLanguages: ['c', 'cpp', 'objc', 'swift'],
        featured: true
    },
    {
        name: (
            <FormattedMessage
                defaultMessage="stdlib (stdlib.h)"
                description="Name for the 'stdlib' extension"
                id="cinder.extension.stdlib.name"
            />
        ),
        extensionId: 'stdlib',
        iconURL: makeBadgeIcon('stdlib.h', '#117864', '#76d7c4'),
        insetIconURL: makeInsetIcon('STD', '#117864'),
        description: (
            <FormattedMessage
                defaultMessage="Memory allocation, conversions, and utilities with stdlib.h."
                description="Description for the 'stdlib' extension"
                id="cinder.extension.stdlib.description"
            />
        ),
        tags: ['cinder', 'standard', 'stdlib'],
        supportedXcodeLanguages: ['c', 'cpp', 'objc', 'swift'],
        featured: true
    }
];
