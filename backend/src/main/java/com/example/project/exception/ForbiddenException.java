package com.example.project.exception;

/**
 * The caller is signed in but may not touch this resource (403). Not 401: the frontend treats any 401
 * as an expired session and logs the user out.
 */
public class ForbiddenException extends RuntimeException {
    public ForbiddenException(String message) {
        super(message);
    }
}
